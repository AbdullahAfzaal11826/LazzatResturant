import crypto from 'crypto';
import { Router } from 'express';
import { optionalAuth, type AuthenticatedRequest } from '../auth.ts';
import {
  getLoyaltySettings,
  normalizePhoneNumber,
  recalculateCustomerCRM,
  validateCouponForCustomer,
} from '../crm.ts';
import {
  deductOrderInventory,
  defaultProductExtras,
  getAllProductExtrasMap,
  getSingleProductExtras,
  SPICE_LEVEL_OPTIONS,
  type ProductExtras,
} from '../menuExtras.ts';
import {
  createGatewayIntent,
  getGatewayStatuses,
  verifyLiveGatewayCallback,
  verifySandboxSignature,
  type GatewayProvider,
} from '../payments.ts';
import { createRateLimiter } from '../rateLimit.ts';
import {
  getSupabaseAdmin,
  getSupabaseAnonKey,
  getSupabaseConfigStatus,
  getSupabaseUrl,
} from '../supabase.ts';

export const publicRouter = Router();

const orderWriteLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 12,
  keyPrefix: 'public-order',
  message: 'Too many order submissions. Please wait a minute before retrying.',
});

const inquiryWriteLimiter = createRateLimiter({
  windowMs: 10 * 60 * 1000,
  max: 15,
  keyPrefix: 'public-inquiry',
  message: 'Too many submissions received. Please wait briefly.',
});

const ALLOWED_SLOTS = [
  '12:30 PM',
  '01:30 PM',
  '02:30 PM',
  '06:00 PM',
  '07:00 PM',
  '08:00 PM',
  '09:00 PM',
  '10:00 PM',
  '11:00 PM',
];

function normalizePhone(phone: string): string {
  return String(phone || '').replace(/[^0-9]/g, '');
}

interface JoinedProductRow {
  id: number;
  category_id: number;
  slug: string;
  name: string;
  description: string;
  price: number;
  discount_price: number | null;
  image_url: string;
  is_available: boolean;
  is_featured: boolean;
  is_popular: boolean;
  popularity_score: number;
  portion_type: 'karahi' | 'qty' | 'single';
  preparation_time: number;
  created_at: string;
  updated_at: string;
  categories?: { name: string; slug: string; is_active?: boolean } | null;
  product_variants?: { id: number; label: string; price: number; sort_order: number }[];
}

function formatProduct(row: JoinedProductRow, extras?: ProductExtras) {
  const variants = [...(row.product_variants || [])].sort(
    (a, b) => a.sort_order - b.sort_order || a.id - b.id
  );
  const resolvedExtras =
    extras ||
    defaultProductExtras({
      name: row.name,
      category_slug: row.categories?.slug || '',
    });
  return {
    id: row.id,
    category_id: row.category_id,
    category_name: row.categories?.name || '',
    category_slug: row.categories?.slug || '',
    slug: row.slug,
    name: row.name,
    description: row.description,
    price: row.price,
    discount_price: row.discount_price,
    image_url: row.image_url,
    is_available: Boolean(row.is_available),
    is_featured: Boolean(row.is_featured),
    is_popular: Boolean(row.is_popular),
    popularity_score: row.popularity_score,
    portion_type: row.portion_type,
    preparation_time: row.preparation_time,
    variants,
    ...resolvedExtras,
  };
}

publicRouter.get('/health', async (_req, res) => {
  const status = getSupabaseConfigStatus();
  const url = getSupabaseUrl();
  const publishableKey = getSupabaseAnonKey();

  let schemaReady = false;
  let schemaError = '';
  let storageBuckets: string[] = [];

  if (status.configured) {
    try {
      const supabase = getSupabaseAdmin();
      const [productsCheck, settingsCheck, bucketsCheck] = await Promise.all([
        supabase.from('products').select('id').limit(1),
        supabase.from('restaurant_settings').select('id').limit(1),
        supabase.storage.listBuckets(),
      ]);
      schemaReady =
        !productsCheck.error &&
        !settingsCheck.error &&
        productsCheck.status < 400 &&
        settingsCheck.status < 400;
      if (productsCheck.error) schemaError = productsCheck.error.message;
      else if (settingsCheck.error) schemaError = settingsCheck.error.message;

      if (bucketsCheck.data) {
        storageBuckets = bucketsCheck.data.map((b) => b.id);
      }
    } catch (err) {
      schemaReady = false;
      schemaError = err instanceof Error ? err.message : 'Health check error';
    }
  }

  const requiredBuckets = ['product-images', 'gallery-images', 'profile-images'];
  const storageReady = requiredBuckets.every((b) => storageBuckets.includes(b));

  res.json({
    ok: true,
    service: 'lazat-restaurant',
    supabaseConfigured: status.configured,
    schemaReady,
    schemaError,
    storageReady,
    storageBuckets,
    urlConfigured: status.urlConfigured,
    anonConfigured: status.anonConfigured,
    // Public browser-safe configuration only (NEVER expose SERVICE_ROLE_KEY)
    supabaseUrl: status.configured ? url : '',
    supabasePublishableKey: status.configured && publishableKey ? publishableKey : '',
  });
});

publicRouter.get('/settings', async (_req, res) => {
  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('restaurant_settings')
      .select('*')
      .eq('id', 1)
      .maybeSingle();

    if (error) {
      res.status(500).json({ error: error.message });
      return;
    }

    const settings = data || {
      id: 1,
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

    res.json({
      ...settings,
      gateways: getGatewayStatuses(),
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to load settings.' });
  }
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
      // fall through to single URL
    }
  }
  return [value];
}

function formatCategory<T extends { image_url?: string | null }>(row: T) {
  const slider_images = parseCategorySliderImages(row.image_url);
  return {
    ...row,
    image_url: slider_images[0] || '',
    slider_images,
  };
}

publicRouter.get('/categories', async (_req, res) => {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('categories')
    .select('*')
    .eq('is_active', true)
    .order('display_order', { ascending: true })
    .order('id', { ascending: true });

  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  res.json((data || []).map(formatCategory));
});

publicRouter.get('/products', async (req, res) => {
  const supabase = getSupabaseAdmin();
  const categorySlug = typeof req.query.category === 'string' ? req.query.category.trim() : '';
  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
  const sort = typeof req.query.sort === 'string' ? req.query.sort : 'popular';
  const popularOnly = req.query.popular === '1';
  const featuredOnly = req.query.featured === '1' || req.query.specialty === '1';

  let query = supabase
    .from('products')
    .select('*, categories!inner(name, slug, is_active), product_variants(id, label, price, sort_order)')
    .eq('categories.is_active', true);

  if (categorySlug && categorySlug !== 'all') {
    query = query.eq('categories.slug', categorySlug);
  }
  if (popularOnly) {
    query = query.eq('is_popular', true);
  }
  if (featuredOnly) {
    query = query.eq('is_featured', true);
  }
  if (sort === 'price_asc') {
    query = query.order('price', { ascending: true }).order('id', { ascending: true });
  } else if (sort === 'price_desc') {
    query = query.order('price', { ascending: false }).order('id', { ascending: true });
  } else {
    query = query.order('popularity_score', { ascending: false }).order('id', { ascending: true });
  }

  const { data, error } = await query;
  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }

  let list = (data as JoinedProductRow[] | null) || [];
  if (search) {
    list = list.filter(
      (p) =>
        p.name.toLowerCase().includes(search) || p.description.toLowerCase().includes(search)
    );
  }

  const extrasMap = await getAllProductExtrasMap();
  res.json(
    list.map((row) =>
      formatProduct(
        row,
        extrasMap.get(row.id) ||
          defaultProductExtras({ name: row.name, category_slug: row.categories?.slug || '' })
      )
    )
  );
});

publicRouter.get('/products/:slug', async (req, res) => {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('products')
    .select('*, categories(name, slug), product_variants(id, label, price, sort_order)')
    .eq('slug', req.params.slug)
    .maybeSingle();

  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  if (!data) {
    res.status(404).json({ error: 'Dish not found.' });
    return;
  }
  const row = data as JoinedProductRow;
  const extras = await getSingleProductExtras(row.id, {
    name: row.name,
    category_slug: row.categories?.slug || '',
  });
  res.json(formatProduct(row, extras));
});

publicRouter.get('/gallery', async (req, res) => {
  const supabase = getSupabaseAdmin();
  const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';

  let query = supabase
    .from('gallery_images')
    .select('*')
    .eq('is_active', true)
    .order('display_order', { ascending: true })
    .order('id', { ascending: false });

  if (category && category !== 'All') {
    query = query.eq('category', category);
  }

  const { data, error } = await query;
  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  res.json(data || []);
});

publicRouter.get('/reviews', async (_req, res) => {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('reviews')
    .select(
      'id, customer_name, rating, food_rating, delivery_rating, experience_rating, review_text, created_at'
    )
    .eq('is_approved', true)
    .eq('feedback_type', 'review')
    .order('id', { ascending: false })
    .limit(24);

  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  res.json(data || []);
});

publicRouter.get('/loyalty/config', async (_req, res) => {
  try {
    const cfg = await getLoyaltySettings();
    res.json(cfg);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load loyalty config.' });
  }
});

publicRouter.get('/unsubscribe', async (req, res) => {
  const token = String(req.query.token || '').trim();
  if (!token) {
    res.status(400).json({ error: 'Invalid unsubscribe link.' });
    return;
  }
  const supabase = getSupabaseAdmin();
  const { data: row } = await supabase
    .from('communication_preferences')
    .select('customer_id')
    .eq('unsubscribe_token', token)
    .maybeSingle();

  if (!row) {
    res.status(404).json({ error: 'Unsubscribe token not found.' });
    return;
  }

  const now = new Date().toISOString();
  await supabase
    .from('communication_preferences')
    .update({
      promotional_messages: false,
      email_notifications: false,
      whatsapp_notifications: false,
      unsubscribed_at: now,
      updated_at: now,
    })
    .eq('customer_id', row.customer_id);

  await supabase
    .from('customer_preferences')
    .update({ marketing_consent: false, communication_preference: 'none', updated_at: now })
    .eq('customer_id', row.customer_id);

  if (req.headers.accept && req.headers.accept.includes('text/html')) {
    res.send(
      `<!doctype html><html><body style="background:#0B0B0B;color:#fff;font-family:sans-serif;padding:48px;text-align:center;">
        <h2 style="color:#D4A64A;">LAZAT RESTAURANT</h2>
        <p>You have been unsubscribed from Lazat Restaurant promotional updates.</p>
      </body></html>`
    );
    return;
  }
  res.json({ ok: true, message: 'Unsubscribed from promotional communications.' });
});

publicRouter.post('/coupons/validate', optionalAuth, async (req: AuthenticatedRequest, res) => {
  const code = String(req.body?.code || '')
    .trim()
    .toUpperCase();
  const subtotal = Number(req.body?.subtotal || 0);
  const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];

  const check = await validateCouponForCustomer({
    code,
    subtotal,
    customerId: req.user?.id ?? null,
    items: rawItems.map((i: { product_id?: number }) => ({ product_id: Number(i.product_id || 0) })),
  });

  if (!check.valid || !check.coupon) {
    res.status(400).json({ error: check.error || 'Coupon is not valid.' });
    return;
  }

  res.json({
    valid: true,
    code: check.coupon.code,
    title: check.coupon.title,
    discount_type: check.coupon.discount_type,
    discount_value: check.coupon.discount_value,
    maximum_discount: check.coupon.maximum_discount,
    discount_amount: check.coupon.discount_amount,
  });
});

publicRouter.post('/orders', orderWriteLimiter, optionalAuth, async (req: AuthenticatedRequest, res) => {
  const {
    idempotency_key,
    customer_name,
    customer_phone,
    customer_email,
    delivery_address,
    city,
    special_instructions,
    delivery_instructions,
    order_type,
    payment_method,
    coupon_code,
    redeem_points,
    items,
  } = req.body || {};

  if (!customer_name || String(customer_name).trim().length < 2) {
    res.status(400).json({ error: 'Full name is required.' });
    return;
  }
  if (!customer_phone || normalizePhone(String(customer_phone)).length < 9) {
    res.status(400).json({ error: 'Please enter a valid Pakistani phone number.' });
    return;
  }
  if (!['delivery', 'pickup', 'dine_in'].includes(order_type)) {
    res.status(400).json({ error: 'Invalid order type.' });
    return;
  }
  if (!['cod', 'cash_pickup', 'jazzcash', 'easypaisa', 'bank_transfer', 'card'].includes(payment_method)) {
    res.status(400).json({ error: 'Invalid payment method.' });
    return;
  }
  if (order_type === 'delivery' && (!delivery_address || String(delivery_address).trim().length < 5)) {
    res.status(400).json({ error: 'Delivery address is required for home delivery.' });
    return;
  }
  if (!Array.isArray(items) || items.length === 0) {
    res.status(400).json({ error: 'Your cart is empty.' });
    return;
  }

  const supabase = getSupabaseAdmin();
  const [{ data: settings }, extrasMap] = await Promise.all([
    supabase.from('restaurant_settings').select('*').eq('id', 1).maybeSingle(),
    getAllProductExtrasMap(),
  ]);

  if (settings) {
    if (
      (payment_method === 'jazzcash' && !settings.jazzcash_enabled) ||
      (payment_method === 'easypaisa' && !settings.easypaisa_enabled) ||
      (payment_method === 'bank_transfer' && !settings.bank_transfer_enabled) ||
      (payment_method === 'card' && !settings.card_enabled)
    ) {
      res.status(400).json({ error: 'Selected payment method is currently unavailable.' });
      return;
    }
  }

  // Server-side inventory & customization verification (never trust client price!)
  const requestedProductIds = items
    .map((it: Record<string, unknown>) => Number(it.product_id))
    .filter((n: number) => Number.isFinite(n));

  const { data: prodRows } = await supabase
    .from('products')
    .select('id, name, categories(slug)')
    .in('id', requestedProductIds);
  const prodInfoMap = new Map<number, { name: string; slug: string }>();
  for (const pr of prodRows || []) {
    const cat = Array.isArray(pr.categories)
      ? pr.categories[0]
      : (pr.categories as { slug?: string } | null);
    prodInfoMap.set(Number(pr.id), { name: pr.name, slug: cat?.slug || '' });
  }

  const itemCustomizationVerify: {
    extraUnitPrice: number;
    noteSummary: string;
  }[] = [];

  // Aggregate requested quantities per product_id in case multiple variants/customizations share stock
  const requestedQtyByProduct = new Map<number, number>();
  for (const item of items as Record<string, unknown>[]) {
    const pid = Number(item.product_id);
    const qty = Math.floor(Number(item.quantity));
    if (Number.isFinite(pid) && qty > 0) {
      requestedQtyByProduct.set(pid, (requestedQtyByProduct.get(pid) || 0) + qty);
    }
  }

  for (const [pid, totalQty] of requestedQtyByProduct.entries()) {
    const hint = prodInfoMap.get(pid);
    const extras =
      extrasMap.get(pid) ||
      defaultProductExtras({ name: hint?.name || '', category_slug: hint?.slug || '' });
    if (extras.track_inventory && extras.stock_quantity < totalQty) {
      res.status(400).json({
        error:
          extras.stock_quantity === 0
            ? `"${hint?.name || 'Dish'}" is currently out of stock.`
            : `Only ${extras.stock_quantity} serving(s) of "${hint?.name || 'Dish'}" remaining today.`,
      });
      return;
    }
  }

  const cleanItems = (items as Record<string, unknown>[]).map((item) => {
    const pid = Number(item.product_id);
    const qty = Math.floor(Number(item.quantity));
    const hint = prodInfoMap.get(pid);
    const extras =
      extrasMap.get(pid) ||
      defaultProductExtras({ name: hint?.name || '', category_slug: hint?.slug || '' });

    const customIds = Array.isArray(item.customization_ids)
      ? item.customization_ids.map((c) => String(c))
      : [];
    const allowedMap = new Map(extras.customizations.map((c) => [c.id, c]));
    let extraUnitPrice = 0;
    const pickedNames: string[] = [];
    for (const cid of customIds) {
      const opt = allowedMap.get(cid);
      if (opt) {
        extraUnitPrice += opt.price;
        pickedNames.push(opt.price > 0 ? `${opt.name} (+Rs.${opt.price})` : opt.name);
      }
    }

    const rawSpice = String(item.spice_level || '').trim();
    const matchedSpice = SPICE_LEVEL_OPTIONS.find((s) => s.id === rawSpice);
    const rawInstructions = String(item.special_instructions || '').trim();
    const parts: string[] = [];
    if (matchedSpice && extras.spice_level !== 'none') {
      parts.push(`Spice: ${matchedSpice.label}`);
    }
    if (pickedNames.length > 0) {
      parts.push(`Add-ons: ${pickedNames.join(', ')}`);
    }
    if (rawInstructions && !parts.some((p) => rawInstructions.includes(p))) {
      parts.push(rawInstructions);
    }
    const mergedNotes = parts.join(' · ').slice(0, 250);
    itemCustomizationVerify.push({ extraUnitPrice, noteSummary: mergedNotes });

    return {
      product_id: pid,
      variant_id: item.variant_id ? Number(item.variant_id) : null,
      quantity: qty,
      special_instructions: mergedNotes,
    };
  });

  const { data, error } = await supabase.rpc('place_order_atomic', {
    p_idempotency_key: idempotency_key ? String(idempotency_key).trim() : null,
    p_customer_id: req.user?.id ?? null,
    p_customer_name: String(customer_name).trim(),
    p_customer_phone: String(customer_phone).trim(),
    p_customer_email: String(customer_email || '').trim().toLowerCase(),
    p_delivery_address: String(delivery_address || '').trim(),
    p_city: String(city || 'Lahore').trim(),
    p_special_instructions: String(special_instructions || delivery_instructions || '').trim(),
    p_order_type: order_type,
    p_payment_method: payment_method,
    p_coupon_code: coupon_code ? String(coupon_code).trim().toUpperCase() : '',
    p_redeem_points: redeem_points ? Math.floor(Number(redeem_points)) : 0,
    p_items: cleanItems,
  });

  if (error) {
    res.status(400).json({ error: error.message || 'Unable to place order.' });
    return;
  }

  const payload = data as {
    order: Record<string, unknown>;
    items: { id: number; product_id: number | null; product_name: string; quantity: number; unit_price: number; total_price: number; [k: string]: unknown }[];
    idempotentReplay?: boolean;
  };

  // Reconcile server-verified add-on pricing & deduct tracked inventory (never on idempotent replay)
  if (!payload.idempotentReplay) {
    const orderId = Number(payload.order.id);
    const orderNumber = String(payload.order.order_number || '');
    const totalAddonDelta = itemCustomizationVerify.reduce(
      (sum, v, idx) => sum + v.extraUnitPrice * (cleanItems[idx]?.quantity || 0),
      0
    );

    if (totalAddonDelta > 0 && Array.isArray(payload.items)) {
      const { data: persistedItems } = await supabase
        .from('order_items')
        .select('*')
        .eq('order_id', orderId)
        .order('id', { ascending: true });

      let newSubtotal = 0;
      const updatedItemList: typeof payload.items = [];
      for (let i = 0; i < (persistedItems || []).length; i++) {
        const oi = persistedItems![i];
        const extra = itemCustomizationVerify[i]?.extraUnitPrice || 0;
        const nextUnit = Number(oi.unit_price) + extra;
        const nextTotal = nextUnit * Number(oi.quantity);
        newSubtotal += nextTotal;
        if (extra > 0) {
          await supabase
            .from('order_items')
            .update({ unit_price: nextUnit, total_price: nextTotal })
            .eq('id', oi.id);
        }
        updatedItemList.push({ ...oi, unit_price: nextUnit, total_price: nextTotal });
      }

      const freeThresh = Number(settings?.free_delivery_threshold ?? 3000);
      const baseFee = Number(settings?.delivery_fee ?? 150);
      const nextDeliveryFee =
        order_type === 'delivery' && newSubtotal < freeThresh ? baseFee : 0;
      const existingDisc = Number(payload.order.discount_amount || 0);
      const existingLoyalty = Number(payload.order.loyalty_discount_amount || 0);
      const nextTotalAmount = Math.max(
        0,
        newSubtotal - existingDisc - existingLoyalty + nextDeliveryFee
      );

      await supabase
        .from('orders')
        .update({
          subtotal: newSubtotal,
          delivery_fee: nextDeliveryFee,
          total_amount: nextTotalAmount,
        })
        .eq('id', orderId);

      await supabase
        .from('payments')
        .update({ amount: nextTotalAmount })
        .eq('order_id', orderId);

      payload.order.subtotal = newSubtotal;
      payload.order.delivery_fee = nextDeliveryFee;
      payload.order.total_amount = nextTotalAmount;
      payload.items = updatedItemList;
    }

    await deductOrderInventory(
      (payload.items || []).map((it) => ({
        product_id: it.product_id,
        product_name: it.product_name,
        quantity: Number(it.quantity || 0),
      })),
      orderNumber
    );
  }

  const productIds = (payload.items || [])
    .map((it) => it.product_id)
    .filter((id): id is number => typeof id === 'number');

  const imageMap = new Map<number, string>();
  if (productIds.length > 0) {
    const { data: prodImgs } = await supabase
      .from('products')
      .select('id, image_url')
      .in('id', productIds);
    for (const p of prodImgs || []) {
      imageMap.set(p.id, p.image_url);
    }
  }

  const hydratedItems = (payload.items || []).map((it) => ({
    ...it,
    image_url: it.product_id ? imageMap.get(it.product_id) || '' : '',
  }));

  if (req.user?.id) {
    await recalculateCustomerCRM(req.user.id);
  }

  res.status(payload.idempotentReplay ? 200 : 201).json({
    order: payload.order,
    items: hydratedItems,
  });
});

publicRouter.post('/payments/create-intent', async (req, res) => {
  const { orderNumber, provider, idempotencyKey } = req.body || {};
  if (!orderNumber || !['jazzcash', 'easypaisa', 'card', 'bank_transfer'].includes(provider)) {
    res.status(400).json({ error: 'Invalid payment intent parameters.' });
    return;
  }

  const supabase = getSupabaseAdmin();
  const { data: order } = await supabase
    .from('orders')
    .select('id, order_number, customer_id, total_amount, payment_status, customer_phone, customer_email')
    .eq('order_number', String(orderNumber).trim().toUpperCase())
    .maybeSingle();

  if (!order) {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }
  if (order.payment_status === 'Paid') {
    res.status(409).json({ error: 'This order has already been paid.' });
    return;
  }

  const key = String(idempotencyKey || `${order.order_number}-${provider}`);
  const { data: existing } = await supabase
    .from('payments')
    .select('id, transaction_reference, payment_status')
    .eq('idempotency_key', key)
    .maybeSingle();

  if (existing && existing.payment_status === 'Paid') {
    res.status(409).json({ error: 'Payment already verified for this idempotency key.' });
    return;
  }

  const host = req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000';
  const proto = req.headers['x-forwarded-proto'] || req.protocol || 'http';
  const callbackUrl = `${proto}://${host}/api/payments/callback/${provider}`;

  const intent = createGatewayIntent({
    provider: provider as GatewayProvider,
    orderNumber: order.order_number,
    amount: order.total_amount,
    customerPhone: order.customer_phone,
    customerEmail: order.customer_email,
    callbackUrl,
  });

  if (existing) {
    await supabase
      .from('payments')
      .update({
        payment_method: provider,
        transaction_reference: intent.providerRef,
        amount: order.total_amount,
        mode: intent.mode,
        payment_status: 'Pending',
        metadata_json: intent,
      })
      .eq('id', existing.id);
  } else {
    await supabase.from('payments').insert({
      order_id: order.id,
      customer_id: order.customer_id,
      payment_method: provider,
      transaction_reference: intent.providerRef,
      idempotency_key: key,
      amount: order.total_amount,
      payment_status: 'Pending',
      mode: intent.mode,
      metadata_json: intent,
    });
  }

  res.json(intent);
});

publicRouter.post('/payments/bank-reference', async (req, res) => {
  const { orderNumber, transactionRef } = req.body || {};
  if (!orderNumber || !transactionRef || String(transactionRef).trim().length < 4) {
    res.status(400).json({ error: 'Valid bank transfer reference is required.' });
    return;
  }

  const supabase = getSupabaseAdmin();
  const { data: order } = await supabase
    .from('orders')
    .select('id, customer_id, total_amount, payment_status')
    .eq('order_number', String(orderNumber).trim().toUpperCase())
    .maybeSingle();

  if (!order) {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }
  if (order.payment_status === 'Paid') {
    res.status(409).json({ error: 'Order is already marked as paid.' });
    return;
  }

  const ref = String(transactionRef).trim().slice(0, 64);

  await supabase
    .from('orders')
    .update({ payment_status: 'Awaiting Verification' })
    .eq('id', order.id);

  await supabase.from('payments').upsert(
    {
      order_id: order.id,
      customer_id: order.customer_id,
      payment_method: 'bank_transfer',
      transaction_reference: ref,
      idempotency_key: `bank-${order.id}-${ref}`,
      amount: order.total_amount,
      payment_status: 'Awaiting Verification',
      mode: 'live',
      gateway_response_reference: ref,
    },
    { onConflict: 'idempotency_key', ignoreDuplicates: true }
  );

  res.json({ ok: true, payment_status: 'Awaiting Verification', transaction_reference: ref });
});

publicRouter.post('/payments/callback/:provider', async (req, res) => {
  const provider = req.params.provider as GatewayProvider;
  if (!['jazzcash', 'easypaisa', 'card'].includes(provider)) {
    res.status(400).json({ error: 'Unsupported payment callback provider.' });
    return;
  }

  const supabase = getSupabaseAdmin();
  const body = (req.body || {}) as Record<string, string>;

  let providerRef = '';
  let amountPkr = 0;
  let verifiedStatus: 'Paid' | 'Failed' = 'Failed';
  let isValidSignature = false;

  if (body.sandboxMode === 'true') {
    providerRef = String(body.providerRef || '');
    amountPkr = Math.round(Number(body.amount || 0));
    const sig = String(body.sandboxSignature || '');

    const { data: paymentRow } = await supabase
      .from('payments')
      .select('id, mode, amount')
      .eq('transaction_reference', providerRef)
      .eq('payment_method', provider)
      .maybeSingle();

    if (paymentRow && paymentRow.mode === 'sandbox') {
      isValidSignature = verifySandboxSignature(providerRef, paymentRow.amount, provider, sig);
      verifiedStatus = isValidSignature && body.outcome !== 'failed' ? 'Paid' : 'Failed';
    }
  } else {
    const result = verifyLiveGatewayCallback(provider, body);
    isValidSignature = result.valid;
    providerRef = result.providerRef;
    amountPkr = result.amountPkr;
    verifiedStatus = result.status === 'verified' ? 'Paid' : 'Failed';
  }

  if (!isValidSignature || !providerRef) {
    res.status(400).json({ error: 'Payment gateway signature verification failed.' });
    return;
  }

  const { data: payment } = await supabase
    .from('payments')
    .select('id, order_id, amount, payment_status')
    .eq('transaction_reference', providerRef)
    .eq('payment_method', provider)
    .maybeSingle();

  if (!payment) {
    res.status(404).json({ error: 'Payment transaction record not found.' });
    return;
  }

  if (payment.payment_status === 'Paid') {
    res.json({ ok: true, payment_status: 'Paid', message: 'Payment already processed.' });
    return;
  }

  if (amountPkr !== payment.amount) {
    await supabase.from('payments').update({ payment_status: 'Failed' }).eq('id', payment.id);
    await supabase.from('orders').update({ payment_status: 'Failed' }).eq('id', payment.order_id);
    res.status(400).json({ error: 'Payment amount mismatch detected.' });
    return;
  }

  const now = new Date().toISOString();
  await supabase
    .from('payments')
    .update({
      payment_status: verifiedStatus,
      verified_at: verifiedStatus === 'Paid' ? now : null,
      gateway_response_reference: providerRef,
    })
    .eq('id', payment.id);

  await supabase
    .from('orders')
    .update({ payment_status: verifiedStatus })
    .eq('id', payment.order_id);

  res.json({
    ok: verifiedStatus === 'Paid',
    payment_status: verifiedStatus,
    transaction_reference: providerRef,
  });
});

publicRouter.get('/orders/track', optionalAuth, async (req: AuthenticatedRequest, res) => {
  const orderNumber = String(req.query.orderNumber || '')
    .trim()
    .toUpperCase();
  const phone = normalizePhone(String(req.query.phone || ''));

  if (!orderNumber) {
    res.status(400).json({ error: 'Order number is required.' });
    return;
  }

  const supabase = getSupabaseAdmin();
  const { data: order } = await supabase
    .from('orders')
    .select('*')
    .eq('order_number', orderNumber)
    .maybeSingle();

  if (!order) {
    res.status(404).json({ error: 'No order found with that order number.' });
    return;
  }

  const isOwner = Boolean(req.user && order.customer_id && req.user.id === order.customer_id);
  const isAdmin = Boolean(req.user && (req.user.role === 'admin' || req.user.role === 'super_admin'));
  const inputNorm = normalizePhoneNumber(String(req.query.phone || ''));
  const orderNorm = normalizePhoneNumber(order.customer_phone);
  const phoneMatches =
    inputNorm.length >= 9 &&
    orderNorm.length >= 9 &&
    orderNorm === inputNorm;

  if (!isOwner && !isAdmin && !phoneMatches) {
    res.status(403).json({
      error: 'Please enter the registered phone number used when placing this order.',
    });
    return;
  }

  const [{ data: rawItems }, { data: payment }] = await Promise.all([
    supabase
      .from('order_items')
      .select('*, products(image_url)')
      .eq('order_id', order.id)
      .order('id', { ascending: true }),
    supabase
      .from('payments')
      .select('payment_method, transaction_reference, payment_status, mode, verified_at')
      .eq('order_id', order.id)
      .order('id', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  const items = (rawItems || []).map((it: { products?: { image_url?: string } | null; [k: string]: unknown }) => {
    const { products, ...rest } = it;
    return { ...rest, image_url: products?.image_url || '' };
  });

  res.json({ order, items, payment: payment || null });
});

publicRouter.get('/reservations/availability', async (req, res) => {
  const date = String(req.query.date || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    res.status(400).json({ error: 'Valid YYYY-MM-DD date required.' });
    return;
  }

  const supabase = getSupabaseAdmin();
  const [{ data: blocked }, { data: booked }] = await Promise.all([
    supabase.from('blocked_slots').select('slot_time, reason').eq('slot_date', date),
    supabase
      .from('reservations')
      .select('reservation_time')
      .eq('reservation_date', date)
      .in('reservation_status', ['Pending', 'Confirmed']),
  ]);

  const blockedMap = new Map((blocked || []).map((b) => [b.slot_time, b.reason]));
  const bookedMap = new Map<string, number>();
  for (const r of booked || []) {
    bookedMap.set(r.reservation_time, (bookedMap.get(r.reservation_time) || 0) + 1);
  }

  const slots = ALLOWED_SLOTS.map((time) => {
    const count = bookedMap.get(time) || 0;
    const blockReason = blockedMap.get(time);
    return {
      time,
      available: !blockReason && count < 8,
      reason: blockReason || (count >= 8 ? 'Fully Booked' : ''),
      bookedCount: count,
    };
  });

  res.json({ date, slots });
});

publicRouter.post('/reservations', inquiryWriteLimiter, optionalAuth, async (req: AuthenticatedRequest, res) => {
  const { customer_name, phone, email, reservation_date, reservation_time, guests, special_request, special_requests } =
    req.body || {};

  if (!customer_name || String(customer_name).trim().length < 2) {
    res.status(400).json({ error: 'Full name is required.' });
    return;
  }
  if (!phone || normalizePhone(String(phone)).length < 9) {
    res.status(400).json({ error: 'Valid phone number is required.' });
    return;
  }
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email))) {
    res.status(400).json({ error: 'Valid email address is required.' });
    return;
  }
  if (!reservation_date || !/^\d{4}-\d{2}-\d{2}$/.test(String(reservation_date))) {
    res.status(400).json({ error: 'Valid reservation date is required.' });
    return;
  }
  if (!ALLOWED_SLOTS.includes(String(reservation_time))) {
    res.status(400).json({ error: 'Please select a valid dining time slot.' });
    return;
  }

  const todayStr = new Date().toISOString().slice(0, 10);
  if (String(reservation_date) < todayStr) {
    res.status(400).json({ error: 'Reservation date cannot be in the past.' });
    return;
  }

  const guestCount = Math.floor(Number(guests));
  if (!Number.isFinite(guestCount) || guestCount < 1 || guestCount > 40) {
    res.status(400).json({ error: 'Number of guests must be between 1 and 40.' });
    return;
  }

  const supabase = getSupabaseAdmin();
  const { data: blocked } = await supabase
    .from('blocked_slots')
    .select('reason')
    .eq('slot_date', reservation_date)
    .eq('slot_time', reservation_time)
    .maybeSingle();

  if (blocked) {
    res.status(409).json({ error: `This time slot is unavailable (${blocked.reason}).` });
    return;
  }

  const cleanEmail = String(email).trim().toLowerCase();
  const cleanPhone = String(phone).trim();

  const { data: existingSlotRows } = await supabase
    .from('reservations')
    .select('id, email, phone')
    .eq('reservation_date', reservation_date)
    .eq('reservation_time', reservation_time)
    .in('reservation_status', ['Pending', 'Confirmed']);

  if ((existingSlotRows || []).length >= 8) {
    res.status(409).json({ error: 'This time slot is fully booked. Please select another time.' });
    return;
  }

  const duplicate = (existingSlotRows || []).some(
    (r) => r.email.toLowerCase() === cleanEmail || r.phone === cleanPhone
  );
  if (duplicate) {
    res.status(409).json({
      error: 'A reservation already exists for this phone/email at the selected date and time.',
    });
    return;
  }

  const referenceCode = `RES-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const { data: created, error } = await supabase
    .from('reservations')
    .insert({
      reference_code: referenceCode,
      customer_id: req.user?.id ?? null,
      customer_name: String(customer_name).trim(),
      phone: cleanPhone,
      email: cleanEmail,
      reservation_date,
      reservation_time,
      guests: guestCount,
      special_request: String(special_request || special_requests || '').trim().slice(0, 300),
      reservation_status: 'Pending',
    })
    .select('*')
    .single();

  if (error) {
    res.status(400).json({ error: error.message });
    return;
  }

  res.status(201).json(created);
});

publicRouter.post('/contact', inquiryWriteLimiter, optionalAuth, async (req: AuthenticatedRequest, res) => {
  const { name, email, phone, subject, message } = req.body || {};
  const cleanName = String(name || '').trim();
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanMessage = String(message || '').trim();

  if (cleanName.length < 2) {
    res.status(400).json({ error: 'Your name must be at least 2 characters.' });
    return;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }
  if (cleanMessage.length < 5 || cleanMessage.length > 2000) {
    res.status(400).json({ error: 'Message must be between 5 and 2000 characters.' });
    return;
  }

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('contact_messages')
    .insert({
      customer_id: req.user?.id ?? null,
      name: cleanName.slice(0, 120),
      email: cleanEmail.slice(0, 160),
      phone: String(phone || '').trim().slice(0, 40),
      subject: String(subject || 'Hospitality Inquiry').trim().slice(0, 160),
      message: cleanMessage,
      status: 'new',
    })
    .select('id, created_at')
    .single();

  if (error) {
    res.status(400).json({ error: error.message });
    return;
  }

  res.status(201).json({
    ok: true,
    id: data.id,
    message: 'Your inquiry has been received by Lazat Restaurant management.',
  });
});
