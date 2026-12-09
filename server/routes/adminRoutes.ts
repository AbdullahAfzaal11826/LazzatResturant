import crypto from 'crypto';
import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import {
  ensureEnvAdminAccountSynced,
  getEnvAdminConfig,
  normalizeAdminEmailInput,
  timingSafeEqualStrings,
} from '../adminAuthConfig.ts';
import {
  requireAdmin,
  setAuthCookie,
  type AuthenticatedRequest,
  type AuthUser,
} from '../auth.ts';
import {
  logCrmAudit,
  processOrderLoyaltyCompletion,
  reverseOrderLoyalty,
} from '../crm.ts';
import {
  defaultProductExtras,
  getAllProductExtrasMap,
  getInventoryTransactions,
  recordInventoryTransaction,
  sanitizeProductExtras,
  saveProductExtras,
} from '../menuExtras.ts';
import { getGatewayStatuses } from '../payments.ts';
import { createRateLimiter } from '../rateLimit.ts';
import { createSupabaseAnonClient, getSupabaseAdmin } from '../supabase.ts';

export const adminRouter = Router();

const adminAuthLimiter = createRateLimiter({
  name: 'admin-auth',
  windowMs: 15 * 60 * 1000,
  max: 12,
  message: 'Too many administrator sign-in attempts. Please wait 15 minutes before retrying.',
});

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = ['image/jpeg', 'image/png', 'image/webp'];
    if (allowed.includes(file.mimetype)) cb(null, true);
    else cb(new Error('Only JPG, PNG, and WebP images are permitted.'));
  },
});

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

adminRouter.get('/bootstrap-status', async (_req, res) => {
  const supabase = getSupabaseAdmin();
  const { count, error, status } = await supabase
    .from('profiles')
    .select('id', { count: 'exact' })
    .in('role', ['admin', 'super_admin'])
    .limit(1);

  if (error) {
    const detail = error.message || `HTTP ${status}`;
    res.status(503).json({
      needsSetup: false,
      schemaPending: true,
      error: `Database setup incomplete (${detail}). Run Supabase migrations 001–006.`,
    });
    return;
  }

  const envConfigured = getEnvAdminConfig().configured;
  res.json({ needsSetup: (count || 0) === 0 && !envConfigured, schemaPending: false });
});

adminRouter.post('/setup', adminAuthLimiter, async (req, res) => {
  const envConfigured = getEnvAdminConfig().configured;
  const supabase = getSupabaseAdmin();
  const { count, error: countErr, status } = await supabase
    .from('profiles')
    .select('id', { count: 'exact' })
    .in('role', ['admin', 'super_admin'])
    .limit(1);

  if (countErr) {
    const detail = countErr.message || `HTTP ${status}`;
    res.status(503).json({
      error: `Database setup incomplete (${detail}). Run Supabase migrations 001–006.`,
    });
    return;
  }

  if (envConfigured || (count || 0) > 0) {
    res.status(403).json({ error: 'Administrator account is already configured.' });
    return;
  }

  const { name, email, username, password } = req.body || {};
  const rawIdentifier = String(email || username || '').trim().toLowerCase();
  const isValidEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawIdentifier);
  const isValidUsername = /^[a-z0-9._-]{3,40}$/.test(rawIdentifier);
  if (!isValidEmail && !isValidUsername) {
    res.status(400).json({ error: 'Valid admin username or email is required.' });
    return;
  }
  const cleanEmail = normalizeAdminEmailInput(rawIdentifier);
  const cleanName = String(name || 'Lazat Administrator').trim();
  if (cleanName.length < 2) {
    res.status(400).json({ error: 'Administrator name is required.' });
    return;
  }
  if (!password || String(password).length < 8) {
    res.status(400).json({ error: 'Password must be at least 8 characters long.' });
    return;
  }

  const { data: existingEmail } = await supabase
    .from('profiles')
    .select('id')
    .ilike('email', cleanEmail)
    .maybeSingle();

  if (existingEmail) {
    res.status(409).json({ error: 'An account with this username/email already exists.' });
    return;
  }

  const { data: created, error: createErr } = await supabase.auth.admin.createUser({
    email: cleanEmail,
    password: String(password),
    email_confirm: true,
    user_metadata: {
      full_name: cleanName,
      username: rawIdentifier.includes('@') ? rawIdentifier.split('@')[0] : rawIdentifier,
    },
  });

  if (createErr || !created?.user) {
    res.status(400).json({ error: createErr?.message || 'Unable to create admin user.' });
    return;
  }

  await supabase
    .from('profiles')
    .upsert(
      {
        id: created.user.id,
        full_name: cleanName,
        email: cleanEmail,
        phone: '',
        role: 'super_admin',
      },
      { onConflict: 'id' }
    );

  const anon = createSupabaseAnonClient();
  const { data: signData, error: signErr } = await anon.auth.signInWithPassword({
    email: cleanEmail,
    password: String(password),
  });

  if (signErr || !signData.session) {
    res.status(500).json({ error: 'Admin created; please sign in.' });
    return;
  }

  const user: AuthUser = {
    id: created.user.id,
    name: cleanName,
    email: cleanEmail,
    phone: '',
    role: 'super_admin',
  };
  setAuthCookie(req, res, signData.session.access_token, signData.session.refresh_token);
  res.status(201).json({
    user,
    token: signData.session.access_token,
    refreshToken: signData.session.refresh_token,
  });
});

adminRouter.post('/login', adminAuthLimiter, async (req, res) => {
  const rawIdentifier = String(
    req.body?.email ?? req.body?.username ?? req.body?.identifier ?? ''
  )
    .trim()
    .toLowerCase();
  const password = String(req.body?.password || '');

  if (!rawIdentifier || !password) {
    res.status(400).json({ error: 'Username/email and password are required.' });
    return;
  }

  const anon = createSupabaseAnonClient();
  const supabase = getSupabaseAdmin();
  const envCfg = getEnvAdminConfig();

  // Path 1: Environment-configured admin override (ADMIN_USERNAME / ADMIN_EMAIL / ADMIN_PASSWORD)
  if (
    envCfg.configured &&
    (rawIdentifier === envCfg.username || rawIdentifier === envCfg.email) &&
    timingSafeEqualStrings(password, envCfg.password)
  ) {
    const synced = await ensureEnvAdminAccountSynced();
    const loginEmail = synced?.email || envCfg.email;
    const { data: envAuthData, error: envAuthErr } = await anon.auth.signInWithPassword({
      email: loginEmail,
      password,
    });

    if (!envAuthErr && envAuthData?.session && envAuthData.user) {
      const { data: envProfile } = await supabase
        .from('profiles')
        .select('id, full_name, email, phone, role, avatar_url')
        .eq('id', envAuthData.user.id)
        .maybeSingle();

      const user: AuthUser = {
        id: envAuthData.user.id,
        name: envProfile?.full_name || 'Lazat Administrator',
        email: envProfile?.email || loginEmail,
        phone: envProfile?.phone || '',
        role: (envProfile?.role as AuthUser['role']) || 'super_admin',
        avatar_url: envProfile?.avatar_url || '',
      };

      setAuthCookie(req, res, envAuthData.session.access_token, envAuthData.session.refresh_token);
      res.json({
        user,
        token: envAuthData.session.access_token,
        refreshToken: envAuthData.session.refresh_token,
      });
      return;
    }
  }

  // Path 2: Resolve username or email against Supabase admin profiles
  const candidateEmails: string[] = [];
  if (rawIdentifier.includes('@')) {
    candidateEmails.push(rawIdentifier);
  } else {
    const { data: adminProfiles } = await supabase
      .from('profiles')
      .select('email, full_name, role')
      .in('role', ['super_admin', 'admin'])
      .order('created_at', { ascending: true });

    const rows = adminProfiles || [];
    const defaultAdminEmail = `${rawIdentifier}@lazatrestaurant.pk`;

    const ranked = [
      ...rows.filter((p) => (p.email || '').toLowerCase() === defaultAdminEmail),
      ...rows.filter((p) => (p.email || '').toLowerCase().split('@')[0] === rawIdentifier),
      ...rows.filter((p) => (p.full_name || '').trim().toLowerCase() === rawIdentifier),
      ...(rawIdentifier === 'admin' ? rows : []),
    ];

    for (const p of ranked) {
      const em = (p.email || '').trim().toLowerCase();
      if (em && !candidateEmails.includes(em)) {
        candidateEmails.push(em);
      }
    }
  }

  let authSession: { access_token: string; refresh_token: string } | null = null;
  let authUserId = '';
  let customerRoleRejected = false;

  for (const candidateEmail of candidateEmails.slice(0, 3)) {
    const { data: authData, error: authErr } = await anon.auth.signInWithPassword({
      email: candidateEmail,
      password,
    });
    if (authErr || !authData?.session || !authData.user) {
      continue;
    }

    const { data: profile } = await supabase
      .from('profiles')
      .select('id, full_name, email, phone, role, avatar_url')
      .eq('id', authData.user.id)
      .maybeSingle();

    if (!profile || (profile.role !== 'admin' && profile.role !== 'super_admin')) {
      customerRoleRejected = true;
      continue;
    }

    authSession = authData.session;
    authUserId = authData.user.id;

    const user: AuthUser = {
      id: profile.id,
      name: profile.full_name,
      email: profile.email,
      phone: profile.phone || '',
      role: profile.role,
      avatar_url: profile.avatar_url || '',
    };

    setAuthCookie(req, res, authSession.access_token, authSession.refresh_token);
    res.json({
      user,
      token: authSession.access_token,
      refreshToken: authSession.refresh_token,
    });
    return;
  }

  if (customerRoleRejected && !authUserId) {
    res.status(403).json({ error: 'Customer accounts cannot access the admin portal.' });
    return;
  }

  res.status(401).json({ error: 'Invalid administrator credentials.' });
});

// Strict Admin Middleware for all routes below
adminRouter.use(requireAdmin);

adminRouter.post('/upload', upload.single('image'), async (req, res) => {
  if (!req.file) {
    res.status(400).json({ error: 'No valid image file uploaded.' });
    return;
  }

  const rawBucket = typeof req.query.bucket === 'string' ? req.query.bucket : 'product-images';
  const bucket = ['product-images', 'gallery-images', 'profile-images'].includes(rawBucket)
    ? rawBucket
    : 'product-images';

  const ext = path.extname(req.file.originalname).toLowerCase();
  const safeExt = ['.jpg', '.jpeg', '.png', '.webp'].includes(ext) ? ext : '.jpg';
  const filePath = `uploads/${Date.now()}-${crypto.randomBytes(4).toString('hex')}${safeExt}`;

  const supabase = getSupabaseAdmin();
  const { error: upErr } = await supabase.storage
    .from(bucket)
    .upload(filePath, req.file.buffer, {
      contentType: req.file.mimetype,
      upsert: false,
    });

  if (upErr) {
    res.status(400).json({ error: upErr.message });
    return;
  }

  const { data: pub } = supabase.storage.from(bucket).getPublicUrl(filePath);
  res.json({ url: pub.publicUrl, bucket, path: filePath });
});

adminRouter.get('/analytics', async (_req, res) => {
  const supabase = getSupabaseAdmin();
  const todayStr = new Date().toISOString().slice(0, 10);
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();

  const [{ data: orders }, { data: orderItems }, { count: totalCustomers }, { count: totalReservations }] =
    await Promise.all([
      supabase.from('orders').select('*').order('id', { ascending: false }),
      supabase.from('order_items').select('order_id, product_name, quantity, total_price'),
      supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'customer'),
      supabase.from('reservations').select('id', { count: 'exact', head: true }),
    ]);

  const allOrders = orders || [];
  const activeOrders = allOrders.filter((o) => o.order_status !== 'Cancelled');
  const activeOrderIds = new Set(activeOrders.map((o) => o.id));

  const totalOrders = allOrders.length;
  const todayOrders = allOrders.filter((o) => String(o.created_at).slice(0, 10) === todayStr).length;
  const totalRevenue = activeOrders.reduce((s, o) => s + Number(o.total_amount || 0), 0);
  const pendingOrders = allOrders.filter((o) =>
    ['Pending', 'Confirmed', 'Preparing'].includes(o.order_status)
  ).length;

  const dishAgg = new Map<string, { name: string; total_qty: number; total_revenue: number }>();
  for (const it of orderItems || []) {
    if (!activeOrderIds.has(it.order_id)) continue;
    const prev = dishAgg.get(it.product_name) || {
      name: it.product_name,
      total_qty: 0,
      total_revenue: 0,
    };
    prev.total_qty += Number(it.quantity || 0);
    prev.total_revenue += Number(it.total_price || 0);
    dishAgg.set(it.product_name, prev);
  }
  const bestSellingDishes = [...dishAgg.values()]
    .sort((a, b) => b.total_qty - a.total_qty)
    .slice(0, 8);

  const dayAgg = new Map<string, { day: string; orders: number; revenue: number }>();
  for (const o of activeOrders) {
    if (String(o.created_at) < sevenDaysAgo) continue;
    const day = String(o.created_at).slice(0, 10);
    const prev = dayAgg.get(day) || { day, orders: 0, revenue: 0 };
    prev.orders += 1;
    prev.revenue += Number(o.total_amount || 0);
    dayAgg.set(day, prev);
  }
  const dailySales = [...dayAgg.values()].sort((a, b) => a.day.localeCompare(b.day));

  const typeAgg = new Map<string, { order_type: string; count: number; revenue: number }>();
  const payAgg = new Map<string, { payment_method: string; count: number; revenue: number }>();
  for (const o of activeOrders) {
    const tPrev = typeAgg.get(o.order_type) || { order_type: o.order_type, count: 0, revenue: 0 };
    tPrev.count += 1;
    tPrev.revenue += Number(o.total_amount || 0);
    typeAgg.set(o.order_type, tPrev);

    const pPrev = payAgg.get(o.payment_method) || {
      payment_method: o.payment_method,
      count: 0,
      revenue: 0,
    };
    pPrev.count += 1;
    pPrev.revenue += Number(o.total_amount || 0);
    payAgg.set(o.payment_method, pPrev);
  }

  res.json({
    totalOrders,
    todayOrders,
    totalRevenue,
    pendingOrders,
    totalCustomers: totalCustomers || 0,
    totalReservations: totalReservations || 0,
    bestSellingDishes,
    dailySales,
    orderTypeBreakdown: [...typeAgg.values()],
    paymentMethodBreakdown: [...payAgg.values()],
    recentOrders: allOrders.slice(0, 10),
    gatewayStatuses: getGatewayStatuses(),
  });
});

function parseCategorySliderImages(raw?: string | null): string[] {
  const value = String(raw || '').trim();
  if (!value) return [];
  if (value.startsWith('[')) {
    try {
      const parsed = JSON.parse(value);
      if (Array.isArray(parsed)) {
        return parsed.map((u) => String(u || '').trim()).filter(Boolean);
      }
    } catch {
      // fall through
    }
  }
  return [value];
}

function serializeCategorySliderImages(sliderImages: unknown, fallbackImageUrl: unknown): string {
  const list = Array.isArray(sliderImages)
    ? Array.from(new Set(sliderImages.map((u) => String(u || '').trim()).filter(Boolean)))
    : [];
  if (list.length > 1) return JSON.stringify(list);
  if (list.length === 1) return list[0];
  return String(fallbackImageUrl || '').trim();
}

function formatCategory<T extends { image_url?: string | null }>(row: T) {
  const slider_images = parseCategorySliderImages(row.image_url);
  return {
    ...row,
    image_url: slider_images[0] || '',
    slider_images,
  };
}

// Categories CRUD
adminRouter.get('/categories', async (_req, res) => {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('categories')
    .select('*')
    .order('display_order', { ascending: true })
    .order('id', { ascending: true });
  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  res.json((data || []).map(formatCategory));
});

adminRouter.post('/categories', async (req, res) => {
  const { name, description, image_url, slider_images, display_order, sort_order, is_active } = req.body || {};
  if (!name || String(name).trim().length < 2) {
    res.status(400).json({ error: 'Category name is required.' });
    return;
  }
  const encodedImage = serializeCategorySliderImages(slider_images, image_url);
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('categories')
    .insert({
      slug: slugify(String(name)),
      name: String(name).trim(),
      description: String(description || '').trim(),
      image_url: encodedImage,
      display_order: Number(display_order ?? sort_order ?? 0),
      is_active: is_active === false ? false : true,
    })
    .select('*')
    .single();
  if (error) {
    res.status(400).json({ error: error.message });
    return;
  }
  res.status(201).json(formatCategory(data));
});

adminRouter.patch('/categories/:id', async (req, res) => {
  const id = Number(req.params.id);
  const { name, description, image_url, slider_images, display_order, sort_order, is_active } = req.body || {};
  const hasImageUpdate = slider_images !== undefined || image_url !== undefined;
  const encodedImage = hasImageUpdate
    ? serializeCategorySliderImages(slider_images, image_url)
    : undefined;
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('categories')
    .update({
      name: String(name || '').trim(),
      slug: slugify(String(name || '')),
      description: String(description || '').trim(),
      ...(encodedImage !== undefined ? { image_url: encodedImage } : {}),
      display_order: Number(display_order ?? sort_order ?? 0),
      is_active: Boolean(is_active),
    })
    .eq('id', id)
    .select('*')
    .single();
  if (error) {
    res.status(400).json({ error: error.message });
    return;
  }
  res.json(formatCategory(data));
});

adminRouter.delete('/categories/:id', async (req, res) => {
  const id = Number(req.params.id);
  const supabase = getSupabaseAdmin();
  const { count } = await supabase
    .from('products')
    .select('id', { count: 'exact', head: true })
    .eq('category_id', id);
  if ((count || 0) > 0) {
    res.status(400).json({ error: 'Cannot delete a category that still contains menu items.' });
    return;
  }
  const { error: delErr } = await supabase.from('categories').delete().eq('id', id);
  if (delErr) {
    res.status(400).json({ error: delErr.message });
    return;
  }
  res.json({ ok: true });
});

// Products CRUD
adminRouter.get('/products', async (_req, res) => {
  const supabase = getSupabaseAdmin();
  const [{ data, error }, extrasMap] = await Promise.all([
    supabase
      .from('products')
      .select('*, categories(name, slug, display_order), product_variants(id, label, price, sort_order)')
      .order('id', { ascending: true }),
    getAllProductExtrasMap(),
  ]);
  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  const formatted = (data || []).map((r) => {
    const row = r as {
      id: number;
      name: string;
      categories?: { name: string; slug: string; display_order?: number } | null;
      product_variants?: { id: number; label: string; price: number; sort_order: number }[];
      [k: string]: unknown;
    };
    const extras =
      extrasMap.get(row.id) ||
      defaultProductExtras({ name: row.name, category_slug: row.categories?.slug });
    return {
      ...row,
      ...extras,
      category_name: row.categories?.name || '',
      category_slug: row.categories?.slug || '',
      variants: [...(row.product_variants || [])].sort(
        (a, b) => a.sort_order - b.sort_order || a.id - b.id
      ),
    };
  });
  res.json(formatted);
});

adminRouter.post('/products', async (req, res) => {
  const {
    category_id,
    name,
    description,
    image_url,
    price,
    base_price,
    discount_price,
    preparation_time,
    is_available,
    is_popular,
    is_featured,
    is_specialty,
    portion_type,
    variants,
  } = req.body || {};

  if (!name || String(name).trim().length < 2) {
    res.status(400).json({ error: 'Dish name is required.' });
    return;
  }
  const priceNum = Math.round(Number(price ?? base_price));
  if (!Number.isFinite(priceNum) || priceNum < 0) {
    res.status(400).json({ error: 'Valid PKR price is required.' });
    return;
  }

  const supabase = getSupabaseAdmin();
  const slug = `${slugify(String(name))}-${crypto.randomBytes(2).toString('hex')}`;
  const { data: prod, error } = await supabase
    .from('products')
    .insert({
      category_id: Number(category_id),
      slug,
      name: String(name).trim(),
      description: String(description || '').trim(),
      image_url: String(image_url || '').trim(),
      price: priceNum,
      discount_price:
        discount_price !== undefined && discount_price !== null && discount_price !== ''
          ? Math.max(0, Math.round(Number(discount_price)))
          : null,
      preparation_time: Math.max(5, Math.round(Number(preparation_time || 25))),
      is_available: is_available === false ? false : true,
      is_popular: Boolean(is_popular),
      is_featured: Boolean(is_featured ?? is_specialty),
      portion_type: ['karahi', 'qty', 'single'].includes(portion_type) ? portion_type : 'single',
    })
    .select('*')
    .single();

  if (error || !prod) {
    res.status(400).json({ error: error?.message || 'Failed to create dish.' });
    return;
  }

  const variantRows =
    Array.isArray(variants) && variants.length > 0
      ? variants
          .filter((v: { label?: string; price?: number }) => v.label && Number(v.price) >= 0)
          .map((v: { label: string; price: number }, idx: number) => ({
            product_id: prod.id,
            label: String(v.label).trim(),
            price: Math.round(Number(v.price)),
            sort_order: idx + 1,
          }))
      : [{ product_id: prod.id, label: 'Standard', price: priceNum, sort_order: 1 }];

  const { data: insertedVars } = await supabase
    .from('product_variants')
    .insert(variantRows)
    .select('*');

  const savedExtras = await saveProductExtras(
    prod.id,
    sanitizeProductExtras(req.body, defaultProductExtras({ name: prod.name })),
    (req as AuthenticatedRequest).user?.email || 'admin@lazatrestaurant.pk'
  );

  res.status(201).json({ ...prod, ...savedExtras, variants: insertedVars || [] });
});

adminRouter.patch('/products/:id', async (req, res) => {
  const id = Number(req.params.id);
  const supabase = getSupabaseAdmin();
  const { data: existing } = await supabase.from('products').select('*').eq('id', id).maybeSingle();
  if (!existing) {
    res.status(404).json({ error: 'Dish not found.' });
    return;
  }

  const b = req.body || {};
  const nextPrice =
    b.price !== undefined
      ? Math.round(Number(b.price))
      : b.base_price !== undefined
      ? Math.round(Number(b.base_price))
      : existing.price;

  const { data: updated, error } = await supabase
    .from('products')
    .update({
      category_id: b.category_id !== undefined ? Number(b.category_id) : existing.category_id,
      name: b.name !== undefined ? String(b.name).trim() : existing.name,
      description: b.description !== undefined ? String(b.description).trim() : existing.description,
      image_url: b.image_url !== undefined ? String(b.image_url).trim() : existing.image_url,
      price: nextPrice,
      discount_price:
        b.discount_price !== undefined
          ? b.discount_price === null || b.discount_price === ''
            ? null
            : Math.max(0, Math.round(Number(b.discount_price)))
          : existing.discount_price,
      preparation_time:
        b.preparation_time !== undefined
          ? Math.max(5, Math.round(Number(b.preparation_time)))
          : existing.preparation_time,
      is_available: b.is_available !== undefined ? Boolean(b.is_available) : existing.is_available,
      is_popular: b.is_popular !== undefined ? Boolean(b.is_popular) : existing.is_popular,
      is_featured:
        b.is_featured !== undefined
          ? Boolean(b.is_featured)
          : b.is_specialty !== undefined
          ? Boolean(b.is_specialty)
          : existing.is_featured,
      portion_type: b.portion_type !== undefined ? b.portion_type : existing.portion_type,
    })
    .eq('id', id)
    .select('*')
    .single();

  if (error || !updated) {
    res.status(400).json({ error: error?.message || 'Unable to update product.' });
    return;
  }

  if (Array.isArray(b.variants)) {
    await supabase.from('product_variants').delete().eq('product_id', id);
    const vRows = b.variants
      .filter((v: { label?: string; price?: number }) => v.label && Number(v.price) >= 0)
      .map((v: { label: string; price: number }, idx: number) => ({
        product_id: id,
        label: String(v.label).trim(),
        price: Math.round(Number(v.price)),
        sort_order: idx + 1,
      }));
    if (vRows.length > 0) {
      await supabase.from('product_variants').insert(vRows);
    }
  }

  const { data: vars } = await supabase
    .from('product_variants')
    .select('id, label, price, sort_order')
    .eq('product_id', id)
    .order('sort_order', { ascending: true });

  const extrasMap = await getAllProductExtrasMap();
  const prevExtras = extrasMap.get(id) || defaultProductExtras({ name: updated.name });
  const savedExtras = await saveProductExtras(
    id,
    sanitizeProductExtras(b, prevExtras),
    (req as AuthenticatedRequest).user?.email || 'admin@lazatrestaurant.pk'
  );

  res.json({ ...updated, ...savedExtras, variants: vars || [] });
});

adminRouter.delete('/products/:id', async (req, res) => {
  const supabase = getSupabaseAdmin();
  const { error } = await supabase.from('products').delete().eq('id', Number(req.params.id));
  if (error) {
    res.status(400).json({ error: error.message });
    return;
  }
  res.json({ ok: true });
});

// Inventory Control & Stock Audit Log
adminRouter.get('/inventory', async (_req, res) => {
  const supabase = getSupabaseAdmin();
  const [{ data: products, error }, extrasMap, transactions] = await Promise.all([
    supabase
      .from('products')
      .select('id, name, price, image_url, is_available, categories(name, slug)')
      .order('id', { ascending: true }),
    getAllProductExtrasMap(),
    getInventoryTransactions(80),
  ]);

  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }

  const items = (products || []).map((p) => {
    const cat = Array.isArray(p.categories)
      ? p.categories[0]
      : (p.categories as { name?: string; slug?: string } | null);
    const extras =
      extrasMap.get(p.id) || defaultProductExtras({ name: p.name, category_slug: cat?.slug });
    return {
      id: p.id,
      name: p.name,
      price: p.price,
      image_url: p.image_url,
      is_available: p.is_available,
      category_name: cat?.name || '',
      track_inventory: extras.track_inventory,
      stock_quantity: extras.stock_quantity,
      low_stock_threshold: extras.low_stock_threshold,
      is_low_stock:
        extras.track_inventory &&
        extras.stock_quantity > 0 &&
        extras.stock_quantity <= extras.low_stock_threshold,
      is_out_of_stock: !p.is_available || (extras.track_inventory && extras.stock_quantity === 0),
    };
  });

  res.json({
    items,
    lowStockCount: items.filter((i) => i.is_low_stock).length,
    outOfStockCount: items.filter((i) => i.is_out_of_stock).length,
    transactions,
  });
});

adminRouter.post('/inventory/adjust', async (req: AuthenticatedRequest, res) => {
  const { product_id, mode, quantity, reason, track_inventory, low_stock_threshold } = req.body || {};
  const productId = Number(product_id);
  if (!Number.isFinite(productId) || productId <= 0) {
    res.status(400).json({ error: 'Valid product ID is required.' });
    return;
  }

  const supabase = getSupabaseAdmin();
  const { data: prod } = await supabase
    .from('products')
    .select('id, name, is_available, categories(slug)')
    .eq('id', productId)
    .maybeSingle();

  if (!prod) {
    res.status(404).json({ error: 'Dish not found.' });
    return;
  }

  const cat = Array.isArray(prod.categories)
    ? prod.categories[0]
    : (prod.categories as { slug?: string } | null);
  const extrasMap = await getAllProductExtrasMap();
  const current =
    extrasMap.get(productId) || defaultProductExtras({ name: prod.name, category_slug: cat?.slug });

  const prevStock = current.stock_quantity;
  const qtyNum = Math.max(0, Math.round(Number(quantity ?? 0)));
  let nextStock = prevStock;
  if (mode === 'restock') nextStock = prevStock + qtyNum;
  else if (mode === 'deduct') nextStock = Math.max(0, prevStock - qtyNum);
  else if (mode === 'set') nextStock = qtyNum;

  const nextTracked = track_inventory !== undefined ? Boolean(track_inventory) : current.track_inventory;
  const nextThreshold =
    low_stock_threshold !== undefined && Number.isFinite(Number(low_stock_threshold))
      ? Math.max(0, Math.round(Number(low_stock_threshold)))
      : current.low_stock_threshold;

  const actorEmail = req.user?.email || 'admin@lazatrestaurant.pk';
  const saved = await saveProductExtras(
    productId,
    {
      ...current,
      track_inventory: nextTracked,
      stock_quantity: nextStock,
      low_stock_threshold: nextThreshold,
    },
    actorEmail
  );

  let nextAvailable = prod.is_available;
  if (nextTracked && nextStock === 0 && prod.is_available) {
    nextAvailable = false;
    await supabase.from('products').update({ is_available: false }).eq('id', productId);
  } else if (nextTracked && nextStock > 0 && !prod.is_available && (mode === 'restock' || mode === 'set')) {
    nextAvailable = true;
    await supabase.from('products').update({ is_available: true }).eq('id', productId);
  }

  const delta = nextStock - prevStock;
  if (delta !== 0) {
    await recordInventoryTransaction({
      product_id: productId,
      product_name: prod.name,
      change_qty: delta,
      previous_stock: prevStock,
      new_stock: nextStock,
      reason: String(reason || (mode === 'restock' ? 'Kitchen restock' : 'Manual stock adjustment')).trim(),
      order_number: '',
      actor_email: actorEmail,
    });
  }

  await logCrmAudit(req.user ?? null, 'inventory_adjust', 'product', productId, {
    mode: mode || 'update',
    previous_stock: prevStock,
    new_stock: nextStock,
    track_inventory: nextTracked,
  });

  res.json({
    ok: true,
    product_id: productId,
    is_available: nextAvailable,
    ...saved,
  });
});

// Orders Management
adminRouter.get('/orders', async (req, res) => {
  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
  const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';
  const date = typeof req.query.date === 'string' ? req.query.date.trim() : '';

  const supabase = getSupabaseAdmin();
  let query = supabase
    .from('orders')
    .select(
      '*, order_items(*, products(image_url)), payments(payment_method, transaction_reference, payment_status, mode, verified_at)'
    )
    .order('id', { ascending: false });

  if (status && status !== 'All') {
    query = query.eq('order_status', status);
  }
  if (date && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
    query = query.gte('created_at', `${date}T00:00:00Z`).lte('created_at', `${date}T23:59:59Z`);
  }

  const { data, error } = await query;
  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }

  let rows = data || [];
  if (search) {
    rows = rows.filter(
      (o) =>
        String(o.order_number).toLowerCase().includes(search) ||
        String(o.customer_name).toLowerCase().includes(search) ||
        String(o.customer_phone).toLowerCase().includes(search)
    );
  }

  const formatted = rows.map((o) => {
    const { order_items, payments, ...rest } = o as {
      order_items?: { products?: { image_url?: string } | null; [k: string]: unknown }[];
      payments?: unknown[];
      [k: string]: unknown;
    };
    return {
      ...rest,
      items: (order_items || []).map((it) => {
        const { products, ...itRest } = it;
        return { ...itRest, image_url: products?.image_url || '' };
      }),
      payment: Array.isArray(payments) && payments.length > 0 ? payments[0] : null,
    };
  });

  res.json(formatted);
});

adminRouter.patch('/orders/:id', async (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  const { order_status, payment_status } = req.body || {};

  const validStatuses = [
    'Pending',
    'Confirmed',
    'Preparing',
    'Ready',
    'Out for Delivery',
    'Delivered',
    'Cancelled',
  ];
  const validPayments = ['Pending', 'Awaiting Verification', 'Paid', 'Failed', 'Refunded'];

  if (order_status && !validStatuses.includes(order_status)) {
    res.status(400).json({ error: 'Invalid order status.' });
    return;
  }
  if (payment_status && !validPayments.includes(payment_status)) {
    res.status(400).json({ error: 'Invalid payment status.' });
    return;
  }

  const supabase = getSupabaseAdmin();
  const { data: existing } = await supabase
    .from('orders')
    .select('id, order_status, payment_status')
    .eq('id', id)
    .maybeSingle();

  if (!existing) {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }

  const nextOrderStatus = order_status || existing.order_status;
  const nextPaymentStatus = payment_status || existing.payment_status;

  const { data: updated, error: updErr } = await supabase
    .from('orders')
    .update({ order_status: nextOrderStatus, payment_status: nextPaymentStatus })
    .eq('id', id)
    .select('*')
    .single();

  if (updErr) {
    res.status(400).json({ error: updErr.message });
    return;
  }

  if (payment_status === 'Paid') {
    await supabase
      .from('payments')
      .update({ payment_status: 'Paid', verified_at: new Date().toISOString() })
      .eq('order_id', id);
  } else if (payment_status === 'Refunded' || payment_status === 'Failed') {
    await supabase.from('payments').update({ payment_status }).eq('order_id', id);
  }

  let loyaltyResult = { awardedPoints: 0 };
  if (nextOrderStatus === 'Cancelled' || nextPaymentStatus === 'Refunded') {
    await reverseOrderLoyalty(id, req.user?.id);
  } else {
    loyaltyResult = await processOrderLoyaltyCompletion(id, req.user?.id);
  }

  await logCrmAudit(req.user ?? null, 'update_order_status', 'order', id, {
    fromStatus: existing.order_status,
    toStatus: nextOrderStatus,
    fromPayment: existing.payment_status,
    toPayment: nextPaymentStatus,
    awardedPoints: loyaltyResult.awardedPoints,
  });

  res.json(updated);
});

// Customers List (UUID IDs)
adminRouter.get('/customers', async (req, res) => {
  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
  const supabase = getSupabaseAdmin();

  const { data: profiles, error } = await supabase
    .from('profiles')
    .select('id, full_name, email, phone, created_at, customer_preferences(total_orders, total_spending)')
    .eq('role', 'customer')
    .order('created_at', { ascending: false });

  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }

  let rows = (profiles || []).map((p) => {
    const pref = Array.isArray(p.customer_preferences)
      ? p.customer_preferences[0]
      : (p.customer_preferences as { total_orders?: number; total_spending?: number } | null);
    return {
      id: p.id,
      name: p.full_name,
      email: p.email,
      phone: p.phone,
      created_at: p.created_at,
      order_count: Number(pref?.total_orders || 0),
      total_spent: Number(pref?.total_spending || 0),
    };
  });

  if (search) {
    rows = rows.filter(
      (r) =>
        r.name.toLowerCase().includes(search) ||
        r.email.toLowerCase().includes(search) ||
        r.phone.toLowerCase().includes(search)
    );
  }
  res.json(rows);
});

adminRouter.get('/customers/:id/orders', async (req, res) => {
  const supabase = getSupabaseAdmin();
  const { data } = await supabase
    .from('orders')
    .select('*')
    .eq('customer_id', req.params.id)
    .order('id', { ascending: false });
  res.json(data || []);
});

// Reservations & Blocked Slots
adminRouter.get('/reservations', async (_req, res) => {
  const supabase = getSupabaseAdmin();
  const { data } = await supabase
    .from('reservations')
    .select('*')
    .order('reservation_date', { ascending: false })
    .order('id', { ascending: false });
  res.json(data || []);
});

adminRouter.patch('/reservations/:id', async (req, res) => {
  const id = Number(req.params.id);
  const status = String(req.body?.reservation_status || req.body?.status || '');
  if (!['Pending', 'Confirmed', 'Rejected', 'Completed', 'Cancelled'].includes(status)) {
    res.status(400).json({ error: 'Invalid reservation status.' });
    return;
  }
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('reservations')
    .update({ reservation_status: status })
    .eq('id', id)
    .select('*')
    .single();
  if (error) {
    res.status(400).json({ error: error.message });
    return;
  }
  res.json(data);
});

adminRouter.get('/blocked-slots', async (_req, res) => {
  const supabase = getSupabaseAdmin();
  const { data } = await supabase
    .from('blocked_slots')
    .select('*')
    .order('slot_date', { ascending: true })
    .order('slot_time', { ascending: true });
  res.json(data || []);
});

adminRouter.post('/blocked-slots', async (req, res) => {
  const { slot_date, slot_time, reason } = req.body || {};
  if (!slot_date || !slot_time) {
    res.status(400).json({ error: 'Date and time slot are required.' });
    return;
  }
  const supabase = getSupabaseAdmin();
  await supabase.from('blocked_slots').upsert(
    {
      slot_date,
      slot_time,
      reason: String(reason || 'Unavailable').trim(),
    },
    { onConflict: 'slot_date,slot_time' }
  );
  const { data } = await supabase
    .from('blocked_slots')
    .select('*')
    .order('slot_date', { ascending: true });
  res.status(201).json(data || []);
});

adminRouter.delete('/blocked-slots/:id', async (req, res) => {
  const supabase = getSupabaseAdmin();
  const { error } = await supabase.from('blocked_slots').delete().eq('id', Number(req.params.id));
  if (error) {
    res.status(400).json({ error: error.message });
    return;
  }
  res.json({ ok: true });
});

// Gallery CRUD
adminRouter.get('/gallery', async (_req, res) => {
  const supabase = getSupabaseAdmin();
  const { data } = await supabase
    .from('gallery_images')
    .select('*')
    .order('display_order', { ascending: true })
    .order('id', { ascending: false });
  res.json(data || []);
});

adminRouter.post('/gallery', async (req, res) => {
  const { title, category, image_url, description, display_order, sort_order } = req.body || {};
  if (!title || !category || !image_url) {
    res.status(400).json({ error: 'Title, category, and image URL are required.' });
    return;
  }
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('gallery_images')
    .insert({
      title: String(title).trim(),
      category: String(category).trim(),
      image_url: String(image_url).trim(),
      description: String(description || '').trim(),
      display_order: Number(display_order ?? sort_order ?? 0),
      is_active: true,
    })
    .select('*')
    .single();
  if (error) {
    res.status(400).json({ error: error.message });
    return;
  }
  res.status(201).json(data);
});

adminRouter.patch('/gallery/:id', async (req, res) => {
  const id = Number(req.params.id);
  const { title, category, image_url, description, display_order, sort_order, is_active } =
    req.body || {};
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('gallery_images')
    .update({
      title: String(title || '').trim(),
      category: String(category || '').trim(),
      image_url: String(image_url || '').trim(),
      ...(description !== undefined ? { description: String(description).trim() } : {}),
      display_order: Number(display_order ?? sort_order ?? 0),
      ...(is_active !== undefined ? { is_active: Boolean(is_active) } : {}),
    })
    .eq('id', id)
    .select('*')
    .single();
  if (error) {
    res.status(400).json({ error: error.message });
    return;
  }
  res.json(data);
});

adminRouter.delete('/gallery/:id', async (req, res) => {
  const supabase = getSupabaseAdmin();
  const { error } = await supabase.from('gallery_images').delete().eq('id', Number(req.params.id));
  if (error) {
    res.status(400).json({ error: error.message });
    return;
  }
  res.json({ ok: true });
});

// Reviews CRUD
adminRouter.get('/reviews', async (_req, res) => {
  const supabase = getSupabaseAdmin();
  const { data } = await supabase.from('reviews').select('*').order('id', { ascending: false });
  res.json(data || []);
});

adminRouter.patch('/reviews/:id', async (req, res) => {
  const id = Number(req.params.id);
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('reviews')
    .update({ is_approved: Boolean(req.body?.is_approved) })
    .eq('id', id)
    .select('*')
    .single();
  if (error) {
    res.status(400).json({ error: error.message });
    return;
  }
  res.json(data);
});

adminRouter.delete('/reviews/:id', async (req, res) => {
  const supabase = getSupabaseAdmin();
  const { error } = await supabase.from('reviews').delete().eq('id', Number(req.params.id));
  if (error) {
    res.status(400).json({ error: error.message });
    return;
  }
  res.json({ ok: true });
});

// Coupons CRUD
adminRouter.get('/coupons', async (_req, res) => {
  const supabase = getSupabaseAdmin();
  const { data } = await supabase.from('coupons').select('*').order('id', { ascending: false });
  res.json(data || []);
});

adminRouter.post('/coupons', async (req, res) => {
  const {
    code,
    title,
    discount_type,
    discount_value,
    minimum_order_amount,
    min_order,
    maximum_discount,
    expiry_date,
    expires_at,
    is_active,
  } = req.body || {};

  const cleanCode = String(code || '').trim().toUpperCase();
  if (!cleanCode || cleanCode.length < 3) {
    res.status(400).json({ error: 'Coupon code must be at least 3 characters.' });
    return;
  }
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('coupons')
    .insert({
      code: cleanCode,
      title: String(title || cleanCode).trim(),
      discount_type: discount_type === 'fixed' ? 'fixed' : 'percentage',
      discount_value: Math.max(1, Math.round(Number(discount_value))),
      minimum_order_amount: Math.max(0, Math.round(Number(minimum_order_amount ?? min_order ?? 0))),
      maximum_discount: maximum_discount ? Math.max(0, Math.round(Number(maximum_discount))) : null,
      expiry_date: expiry_date ?? expires_at ?? null,
      is_active: is_active === false ? false : true,
    })
    .select('*')
    .single();

  if (error) {
    res.status(400).json({ error: error.message });
    return;
  }
  res.status(201).json(data);
});

adminRouter.patch('/coupons/:id', async (req, res) => {
  const id = Number(req.params.id);
  const supabase = getSupabaseAdmin();
  const { data: existing } = await supabase.from('coupons').select('*').eq('id', id).maybeSingle();
  if (!existing) {
    res.status(404).json({ error: 'Coupon not found.' });
    return;
  }
  const b = req.body || {};
  const { data, error } = await supabase
    .from('coupons')
    .update({
      is_active: b.is_active !== undefined ? Boolean(b.is_active) : existing.is_active,
      discount_value:
        b.discount_value !== undefined ? Math.round(Number(b.discount_value)) : existing.discount_value,
      minimum_order_amount:
        b.minimum_order_amount !== undefined
          ? Math.round(Number(b.minimum_order_amount))
          : b.min_order !== undefined
          ? Math.round(Number(b.min_order))
          : existing.minimum_order_amount,
      expiry_date:
        b.expiry_date !== undefined
          ? b.expiry_date
          : b.expires_at !== undefined
          ? b.expires_at
          : existing.expiry_date,
    })
    .eq('id', id)
    .select('*')
    .single();

  if (error) {
    res.status(400).json({ error: error.message });
    return;
  }
  res.json(data);
});

adminRouter.delete('/coupons/:id', async (req, res) => {
  const supabase = getSupabaseAdmin();
  const { error } = await supabase.from('coupons').delete().eq('id', Number(req.params.id));
  if (error) {
    res.status(400).json({ error: error.message });
    return;
  }
  res.json({ ok: true });
});

// Restaurant, Delivery & Payment Settings
adminRouter.patch('/settings', async (req, res) => {
  const supabase = getSupabaseAdmin();
  const { data: existing, error: fetchError } = await supabase
    .from('restaurant_settings')
    .select('*')
    .eq('id', 1)
    .maybeSingle();

  if (fetchError) {
    res.status(400).json({ error: fetchError.message });
    return;
  }

  const base = existing || {
    name: 'LAZAT RESTAURANT',
    tagline: 'LAZAT — HAR NIWAL MEIN ASLI PUNJABI ZAIKA.',
    logo_url: '',
    address: 'Plot 48, Block C-3, Main Boulevard Gulberg III, Lahore, Pakistan',
    phone: '+92 42 3578 4920',
    whatsapp: '+92 300 8451920',
    email: 'hospitality@lazatrestaurant.pk',
    opening_hours: 'Mon – Sun: 12:00 PM – 12:30 AM',
    delivery_fee: 150,
    free_delivery_threshold: 3000,
    min_order_amount: 500,
    dine_in_enabled: true,
    prep_time_minutes: 35,
    instagram_url: 'https://instagram.com/lazatrestaurantpk',
    facebook_url: 'https://facebook.com/lazatrestaurantpk',
    jazzcash_enabled: true,
    easypaisa_enabled: true,
    bank_transfer_enabled: true,
    card_enabled: true,
    bank_account_title: 'Lazat Hospitality Pvt Ltd',
    bank_name: 'Meezan Bank Limited',
    bank_iban: 'PK36MEZN0002010104829104',
  };

  const b = req.body || {};
  const { data: updated, error } = await supabase
    .from('restaurant_settings')
    .upsert(
      {
        id: 1,
        name: b.name ?? base.name,
        tagline: b.tagline ?? base.tagline,
        logo_url: b.logo_url ?? base.logo_url,
        address: b.address ?? base.address,
        phone: b.phone ?? base.phone,
        whatsapp: b.whatsapp ?? base.whatsapp,
        email: b.email ?? base.email,
        opening_hours: b.opening_hours ?? base.opening_hours,
        delivery_fee:
          b.delivery_fee !== undefined ? Math.round(Number(b.delivery_fee)) : base.delivery_fee,
        free_delivery_threshold:
          b.free_delivery_threshold !== undefined
            ? Math.round(Number(b.free_delivery_threshold))
            : base.free_delivery_threshold,
        min_order_amount:
          b.min_order_amount !== undefined
            ? Math.round(Number(b.min_order_amount))
            : base.min_order_amount,
        dine_in_enabled:
          b.dine_in_enabled !== undefined ? Boolean(b.dine_in_enabled) : base.dine_in_enabled,
        prep_time_minutes:
          b.prep_time_minutes !== undefined
            ? Math.round(Number(b.prep_time_minutes))
            : base.prep_time_minutes,
        instagram_url: b.instagram_url ?? base.instagram_url,
        facebook_url: b.facebook_url ?? base.facebook_url,
        jazzcash_enabled:
          b.jazzcash_enabled !== undefined ? Boolean(b.jazzcash_enabled) : base.jazzcash_enabled,
        easypaisa_enabled:
          b.easypaisa_enabled !== undefined ? Boolean(b.easypaisa_enabled) : base.easypaisa_enabled,
        bank_transfer_enabled:
          b.bank_transfer_enabled !== undefined
            ? Boolean(b.bank_transfer_enabled)
            : base.bank_transfer_enabled,
        card_enabled: b.card_enabled !== undefined ? Boolean(b.card_enabled) : base.card_enabled,
        bank_account_title: b.bank_account_title ?? base.bank_account_title,
        bank_name: b.bank_name ?? base.bank_name,
        bank_iban: b.bank_iban ?? base.bank_iban,
      },
      { onConflict: 'id' }
    )
    .select('*')
    .single();

  if (error) {
    res.status(400).json({ error: error.message });
    return;
  }
  res.json({ ...updated, gateways: getGatewayStatuses() });
});

// Contact Inquiries Management
adminRouter.get('/contact-messages', async (_req, res) => {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('contact_messages')
    .select('*')
    .order('id', { ascending: false })
    .limit(100);
  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  res.json(data || []);
});

adminRouter.patch('/contact-messages/:id', async (req, res) => {
  const id = Number(req.params.id);
  const { status, admin_notes } = req.body || {};
  const cleanStatus = ['new', 'in_progress', 'resolved'].includes(status) ? status : undefined;
  const supabase = getSupabaseAdmin();

  const updatePayload: Record<string, unknown> = {};
  if (cleanStatus) updatePayload.status = cleanStatus;
  if (admin_notes !== undefined) updatePayload.admin_notes = String(admin_notes).trim().slice(0, 600);

  const { data, error } = await supabase
    .from('contact_messages')
    .update(updatePayload)
    .eq('id', id)
    .select('*')
    .single();
  if (error) {
    res.status(400).json({ error: error.message });
    return;
  }
  res.json(data);
});
