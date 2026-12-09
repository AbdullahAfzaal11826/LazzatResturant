import crypto from 'crypto';
import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import {
  clearAuthCookie,
  requireAuth,
  resolveUserFromRequest,
  setAuthCookie,
  type AuthenticatedRequest,
  type AuthUser,
} from '../auth.ts';
import {
  ensureCustomerRecords,
  formatCustomerCode,
  getLoyaltySettings,
  normalizePhoneNumber,
  validateCouponForCustomer,
} from '../crm.ts';
import {
  getCustomerFavoriteProductIds,
  toggleCustomerFavoriteProduct,
} from '../menuExtras.ts';
import { createRateLimiter } from '../rateLimit.ts';
import { createSupabaseAnonClient, getSupabaseAdmin } from '../supabase.ts';

export const authRouter = Router();

const authAttemptLimiter = createRateLimiter({
  name: 'customer-auth',
  windowMs: 15 * 60 * 1000,
  max: 25,
  message: 'Too many authentication attempts. Please wait a few minutes before trying again.',
});

const avatarUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)) cb(null, true);
    else cb(new Error('Only JPG, PNG, and WebP images are permitted.'));
  },
});

authRouter.post('/register', authAttemptLimiter, async (req, res) => {
  const { name, email, phone, password, date_of_birth, marketing_consent } = req.body || {};
  if (!name || String(name).trim().length < 2) {
    res.status(400).json({ error: 'Full name is required.' });
    return;
  }
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    res.status(400).json({ error: 'Valid email address is required.' });
    return;
  }
  if (!phone || String(phone).replace(/[^0-9]/g, '').length < 9) {
    res.status(400).json({ error: 'Valid phone number is required.' });
    return;
  }
  if (!password || String(password).length < 8) {
    res.status(400).json({ error: 'Password must be at least 8 characters long.' });
    return;
  }

  const cleanDob =
    date_of_birth && /^\d{4}-\d{2}-\d{2}$/.test(String(date_of_birth)) ? String(date_of_birth) : '';

  const supabase = getSupabaseAdmin();
  const { data: existingProfile } = await supabase
    .from('profiles')
    .select('id')
    .ilike('email', cleanEmail)
    .maybeSingle();

  if (existingProfile) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  const cleanName = String(name).trim();
  const cleanPhone = String(phone).trim();

  const { data: created, error: createErr } = await supabase.auth.admin.createUser({
    email: cleanEmail,
    password: String(password),
    email_confirm: true,
    user_metadata: {
      full_name: cleanName,
      phone: cleanPhone,
      marketing_consent: Boolean(marketing_consent),
    },
  });

  if (createErr || !created?.user) {
    const status = createErr?.message?.toLowerCase().includes('already') ? 409 : 400;
    res.status(status).json({ error: createErr?.message || 'Unable to register account.' });
    return;
  }

  const userId = created.user.id;
  await supabase
    .from('profiles')
    .upsert(
      {
        id: userId,
        full_name: cleanName,
        email: cleanEmail,
        phone: cleanPhone,
        phone_normalized: normalizePhoneNumber(cleanPhone),
        role: 'customer',
        date_of_birth: cleanDob || null,
      },
      { onConflict: 'id' }
    );

  await ensureCustomerRecords(userId, {
    dateOfBirth: cleanDob,
    marketingConsent: Boolean(marketing_consent),
  });

  const anon = createSupabaseAnonClient();
  const { data: signInData, error: signErr } = await anon.auth.signInWithPassword({
    email: cleanEmail,
    password: String(password),
  });

  if (signErr || !signInData.session) {
    res.status(500).json({ error: signErr?.message || 'Account created, please sign in.' });
    return;
  }

  const user: AuthUser = {
    id: userId,
    name: cleanName,
    email: cleanEmail,
    phone: cleanPhone,
    role: 'customer',
    avatar_url: '',
    date_of_birth: cleanDob || null,
  };

  setAuthCookie(
    req,
    res,
    signInData.session.access_token,
    signInData.session.refresh_token
  );
  res.status(201).json({
    user,
    token: signInData.session.access_token,
    refreshToken: signInData.session.refresh_token,
  });
});

authRouter.post('/login', authAttemptLimiter, async (req, res) => {
  const cleanEmail = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');

  if (!cleanEmail || !password) {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }

  const anon = createSupabaseAnonClient();
  const { data: authData, error: authErr } = await anon.auth.signInWithPassword({
    email: cleanEmail,
    password,
  });

  if (authErr || !authData?.session || !authData.user) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  const supabase = getSupabaseAdmin();
  const { data: profile } = await supabase
    .from('profiles')
    .select('id, full_name, email, phone, role, avatar_url, date_of_birth')
    .eq('id', authData.user.id)
    .maybeSingle();

  if (profile && profile.role === 'customer') {
    await ensureCustomerRecords(profile.id);
  }

  const user: AuthUser = {
    id: authData.user.id,
    name: profile?.full_name || cleanEmail.split('@')[0],
    email: profile?.email || cleanEmail,
    phone: profile?.phone || '',
    role: (profile?.role || 'customer') as AuthUser['role'],
    avatar_url: profile?.avatar_url || '',
    date_of_birth: profile?.date_of_birth || null,
  };

  setAuthCookie(
    req,
    res,
    authData.session.access_token,
    authData.session.refresh_token
  );
  res.json({
    user,
    token: authData.session.access_token,
    refreshToken: authData.session.refresh_token,
  });
});

authRouter.post('/logout', (req, res) => {
  clearAuthCookie(req, res);
  res.json({ ok: true });
});

authRouter.get('/me', async (req, res) => {
  const resolved = await resolveUserFromRequest(req, res);
  if (!resolved) {
    res.json({ user: null, token: null });
    return;
  }
  res.json({ user: resolved.user, token: resolved.token });
});

authRouter.post('/forgot-password', authAttemptLimiter, async (req, res) => {
  const cleanEmail = String(req.body?.email || '').trim().toLowerCase();
  if (!cleanEmail) {
    res.status(400).json({ error: 'Email address is required.' });
    return;
  }

  const host = req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000';
  const proto = req.headers['x-forwarded-proto'] || req.protocol || 'http';
  const redirectTo = `${process.env.APP_URL?.replace(/\/$/, '') || `${proto}://${host}`}/reset-password`;

  const anon = createSupabaseAnonClient();
  await anon.auth.resetPasswordForEmail(cleanEmail, { redirectTo });

  res.json({
    ok: true,
    message:
      'If an account exists for that email, a password recovery email has been dispatched via Supabase Auth.',
  });
});

authRouter.post('/reset-password', authAttemptLimiter, async (req, res) => {
  const accessToken = String(req.body?.accessToken || req.body?.token || '').trim();
  const newPassword = String(req.body?.password || '');

  if (!accessToken) {
    res.status(400).json({ error: 'Password recovery token is missing. Please open the link from your email.' });
    return;
  }
  if (newPassword.length < 8) {
    res.status(400).json({ error: 'New password must be at least 8 characters long.' });
    return;
  }

  const supabase = getSupabaseAdmin();
  const { data: userData, error: userErr } = await supabase.auth.getUser(accessToken);
  if (userErr || !userData?.user) {
    res.status(400).json({ error: 'Password reset link is invalid or has expired.' });
    return;
  }

  const { error: updErr } = await supabase.auth.admin.updateUserById(userData.user.id, {
    password: newPassword,
  });
  if (updErr) {
    res.status(400).json({ error: updErr.message });
    return;
  }

  res.json({ ok: true, message: 'Password updated successfully. You may now sign in.' });
});

authRouter.patch('/profile', requireAuth, async (req: AuthenticatedRequest, res) => {
  const { name, phone, date_of_birth, avatar_url } = req.body || {};
  if (!name || String(name).trim().length < 2) {
    res.status(400).json({ error: 'Full name is required.' });
    return;
  }

  const cleanPhone = String(phone || '').trim();
  const cleanDob =
    date_of_birth && /^\d{4}-\d{2}-\d{2}$/.test(String(date_of_birth))
      ? String(date_of_birth)
      : undefined;

  const updatePayload: Record<string, unknown> = {
    full_name: String(name).trim(),
    phone: cleanPhone,
    phone_normalized: normalizePhoneNumber(cleanPhone),
  };
  if (cleanDob !== undefined) updatePayload.date_of_birth = cleanDob;
  if (typeof avatar_url === 'string') updatePayload.avatar_url = avatar_url.trim();

  const supabase = getSupabaseAdmin();
  const { data: updated, error } = await supabase
    .from('profiles')
    .update(updatePayload)
    .eq('id', req.user!.id)
    .select('id, full_name, email, phone, role, avatar_url, date_of_birth')
    .single();

  if (error || !updated) {
    res.status(400).json({ error: error?.message || 'Unable to update profile.' });
    return;
  }

  await ensureCustomerRecords(req.user!.id, { dateOfBirth: cleanDob });

  res.json({
    user: {
      id: updated.id,
      name: updated.full_name,
      email: updated.email,
      phone: updated.phone,
      role: updated.role,
      avatar_url: updated.avatar_url || '',
      date_of_birth: updated.date_of_birth || null,
    },
  });
});

authRouter.post(
  '/avatar',
  requireAuth,
  avatarUpload.single('image'),
  async (req: AuthenticatedRequest, res) => {
    if (!req.file) {
      res.status(400).json({ error: 'No valid image file uploaded.' });
      return;
    }

    const supabase = getSupabaseAdmin();
    const ext = path.extname(req.file.originalname).toLowerCase();
    const safeExt = ['.jpg', '.jpeg', '.png', '.webp'].includes(ext) ? ext : '.jpg';
    const filePath = `${req.user!.id}/avatar-${Date.now()}-${crypto.randomBytes(3).toString('hex')}${safeExt}`;

    const { error: upErr } = await supabase.storage
      .from('profile-images')
      .upload(filePath, req.file.buffer, {
        contentType: req.file.mimetype,
        upsert: true,
      });

    if (upErr) {
      res.status(400).json({ error: upErr.message });
      return;
    }

    const { data: pub } = supabase.storage.from('profile-images').getPublicUrl(filePath);
    await supabase.from('profiles').update({ avatar_url: pub.publicUrl }).eq('id', req.user!.id);

    res.json({ avatar_url: pub.publicUrl });
  }
);

authRouter.post('/change-password', requireAuth, async (req: AuthenticatedRequest, res) => {
  const { currentPassword, newPassword } = req.body || {};
  if (!newPassword || String(newPassword).length < 8) {
    res.status(400).json({ error: 'New password must be at least 8 characters.' });
    return;
  }

  const anon = createSupabaseAnonClient();
  const { error: checkErr } = await anon.auth.signInWithPassword({
    email: req.user!.email,
    password: String(currentPassword || ''),
  });

  if (checkErr) {
    res.status(401).json({ error: 'Current password is incorrect.' });
    return;
  }

  const supabase = getSupabaseAdmin();
  const { error: updErr } = await supabase.auth.admin.updateUserById(req.user!.id, {
    password: String(newPassword),
  });

  if (updErr) {
    res.status(400).json({ error: updErr.message });
    return;
  }

  res.json({ ok: true });
});

authRouter.get('/addresses', requireAuth, async (req: AuthenticatedRequest, res) => {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('customer_addresses')
    .select('*')
    .eq('customer_id', req.user!.id)
    .order('is_default', { ascending: false })
    .order('id', { ascending: false });

  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  res.json(data || []);
});

authRouter.post('/addresses', requireAuth, async (req: AuthenticatedRequest, res) => {
  const {
    address_title,
    label,
    complete_address,
    street,
    city,
    delivery_instructions,
    notes,
    is_default,
  } = req.body || {};

  const addrText = String(complete_address || street || '').trim();
  if (addrText.length < 5) {
    res.status(400).json({ error: 'Street address is required.' });
    return;
  }

  const supabase = getSupabaseAdmin();
  if (is_default) {
    await supabase
      .from('customer_addresses')
      .update({ is_default: false })
      .eq('customer_id', req.user!.id);
  }

  const { error: insErr } = await supabase.from('customer_addresses').insert({
    customer_id: req.user!.id,
    address_title: String(address_title || label || 'Home').trim(),
    complete_address: addrText,
    city: String(city || 'Lahore').trim(),
    delivery_instructions: String(delivery_instructions || notes || '').trim(),
    is_default: Boolean(is_default),
  });

  if (insErr) {
    res.status(400).json({ error: insErr.message });
    return;
  }

  const { data: rows } = await supabase
    .from('customer_addresses')
    .select('*')
    .eq('customer_id', req.user!.id)
    .order('is_default', { ascending: false })
    .order('id', { ascending: false });

  res.status(201).json(rows || []);
});

authRouter.delete('/addresses/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
  const supabase = getSupabaseAdmin();
  const { error } = await supabase
    .from('customer_addresses')
    .delete()
    .eq('id', Number(req.params.id))
    .eq('customer_id', req.user!.id);
  if (error) {
    res.status(400).json({ error: error.message });
    return;
  }
  res.json({ ok: true });
});

authRouter.get('/orders', requireAuth, async (req: AuthenticatedRequest, res) => {
  const supabase = getSupabaseAdmin();
  const { data: orders, error } = await supabase
    .from('orders')
    .select('*, order_items(*, products(image_url))')
    .eq('customer_id', req.user!.id)
    .order('id', { ascending: false });

  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }

  const formatted = (orders || []).map((o) => {
    const { order_items, ...rest } = o as {
      order_items?: { products?: { image_url?: string } | null; [k: string]: unknown }[];
      [k: string]: unknown;
    };
    return {
      ...rest,
      items: (order_items || []).map((it) => {
        const { products, ...itRest } = it;
        return { ...itRest, image_url: products?.image_url || '' };
      }),
    };
  });

  res.json(formatted);
});

authRouter.get('/reservations', requireAuth, async (req: AuthenticatedRequest, res) => {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('reservations')
    .select('*')
    .or(`customer_id.eq.${req.user!.id},email.ilike.${req.user!.email}`)
    .order('id', { ascending: false });

  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  res.json(data || []);
});

authRouter.get('/crm-summary', requireAuth, async (req: AuthenticatedRequest, res) => {
  const customerId = req.user!.id;
  await ensureCustomerRecords(customerId);
  const supabase = getSupabaseAdmin();

  const [
    { data: prof },
    { data: loyAcc },
    { data: custPref },
    { data: commPrefs },
    loyaltyConfig,
    { data: loyTx },
    { data: activeCoupons },
    { data: deliveredOrdersRaw },
    { data: myReviews },
    { data: myComplaints },
  ] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', customerId).single(),
    supabase.from('loyalty_accounts').select('*').eq('customer_id', customerId).maybeSingle(),
    supabase.from('customer_preferences').select('*').eq('customer_id', customerId).maybeSingle(),
    supabase.from('communication_preferences').select('*').eq('customer_id', customerId).maybeSingle(),
    getLoyaltySettings(),
    supabase
      .from('loyalty_transactions')
      .select('*, orders(order_number)')
      .eq('customer_id', customerId)
      .order('id', { ascending: false })
      .limit(40),
    supabase.from('coupons').select('*').eq('is_active', true).order('id', { ascending: false }),
    supabase
      .from('orders')
      .select('id, order_number, total_amount, created_at, order_type')
      .eq('customer_id', customerId)
      .eq('order_status', 'Delivered')
      .order('id', { ascending: false }),
    supabase
      .from('reviews')
      .select('*, orders(order_number)')
      .eq('customer_id', customerId)
      .order('id', { ascending: false }),
    supabase
      .from('complaints')
      .select('*, orders(order_number)')
      .eq('customer_id', customerId)
      .order('id', { ascending: false }),
  ]);

  const reviewedOrderIds = new Set(
    (myReviews || [])
      .filter((r) => r.feedback_type === 'review' && r.order_id)
      .map((r) => Number(r.order_id))
  );
  const deliveredOrders = (deliveredOrdersRaw || []).filter((o) => !reviewedOrderIds.has(o.id));

  const eligibleCoupons = [];
  for (const c of activeCoupons || []) {
    const check = await validateCouponForCustomer({
      code: c.code,
      subtotal: Math.max(Number(c.minimum_order_amount || 0), 100000),
      customerId,
    });
    if (check.valid) eligibleCoupons.push(c);
  }

  const loyaltyTransactions = (loyTx || []).map(
    (t: { orders?: { order_number?: string } | null; [k: string]: unknown }) => {
      const { orders, ...rest } = t;
      return { ...rest, order_number: orders?.order_number || null };
    }
  );

  const myFeedback = (myReviews || []).map(
    (r: { orders?: { order_number?: string } | null; [k: string]: unknown }) => {
      const { orders, ...rest } = r;
      return { ...rest, order_number: orders?.order_number || null };
    }
  );

  const formattedComplaints = (myComplaints || []).map(
    (c: { orders?: { order_number?: string } | null; [k: string]: unknown }) => {
      const { orders, ...rest } = c;
      return { ...rest, order_number: orders?.order_number || null };
    }
  );

  res.json({
    profile: {
      id: customerId,
      customer_code: formatCustomerCode(customerId),
      full_name: prof?.full_name || req.user!.name,
      email: prof?.email || req.user!.email,
      phone: prof?.phone || req.user!.phone,
      avatar_url: prof?.avatar_url || '',
      date_of_birth: prof?.date_of_birth || '',
      membership_level: loyAcc?.membership_level || 'Bronze',
      loyalty_points: Number(loyAcc?.available_points || 0),
      lifetime_points: Number(loyAcc?.total_points || 0),
      total_orders: Number(custPref?.total_orders || 0),
      total_spending: Number(custPref?.total_spending || 0),
      preferred_payment_method: custPref?.preferred_payment_method || '',
      created_at: prof?.created_at || new Date().toISOString(),
    },
    loyaltyConfig,
    loyaltyTransactions,
    communicationPreferences: commPrefs
      ? {
          marketing_consent: Boolean(commPrefs.promotional_messages) && !commPrefs.unsubscribed_at,
          email_notifications: Boolean(commPrefs.email_notifications),
          whatsapp_notifications: Boolean(commPrefs.whatsapp_notifications),
          promotional_messages: Boolean(commPrefs.promotional_messages),
          unsubscribed_at: commPrefs.unsubscribed_at,
        }
      : null,
    eligibleCoupons,
    deliveredOrders,
    myFeedback,
    myComplaints: formattedComplaints,
  });
});

authRouter.patch('/preferences', requireAuth, async (req: AuthenticatedRequest, res) => {
  const customerId = req.user!.id;
  await ensureCustomerRecords(customerId);
  const supabase = getSupabaseAdmin();

  const {
    date_of_birth,
    marketing_consent,
    promotional_messages,
    email_notifications,
    whatsapp_notifications,
    email_promotions,
    whatsapp_promotions,
  } = req.body || {};

  if (date_of_birth !== undefined) {
    const cleanDob = String(date_of_birth).trim();
    if (cleanDob && !/^\d{4}-\d{2}-\d{2}$/.test(cleanDob)) {
      res.status(400).json({ error: 'Birth date must use YYYY-MM-DD format.' });
      return;
    }
    await supabase
      .from('profiles')
      .update({ date_of_birth: cleanDob || null })
      .eq('id', customerId);
  }

  const { data: current } = await supabase
    .from('communication_preferences')
    .select('*')
    .eq('customer_id', customerId)
    .maybeSingle();

  const rawPromo = promotional_messages !== undefined ? promotional_messages : marketing_consent;
  const nextPromo =
    rawPromo !== undefined ? Boolean(rawPromo) : Boolean(current?.promotional_messages);
  const nextEmail =
    email_notifications !== undefined
      ? Boolean(email_notifications)
      : email_promotions !== undefined
      ? Boolean(email_promotions)
      : Boolean(current?.email_notifications ?? true);
  const nextWa =
    whatsapp_notifications !== undefined
      ? Boolean(whatsapp_notifications)
      : whatsapp_promotions !== undefined
      ? Boolean(whatsapp_promotions)
      : Boolean(current?.whatsapp_notifications ?? true);

  const now = new Date().toISOString();
  await supabase
    .from('communication_preferences')
    .update({
      promotional_messages: nextPromo,
      email_notifications: nextEmail,
      whatsapp_notifications: nextWa,
      unsubscribed_at: nextPromo ? null : current?.unsubscribed_at || now,
      updated_at: now,
    })
    .eq('customer_id', customerId);

  await supabase
    .from('customer_preferences')
    .update({
      marketing_consent: nextPromo,
      communication_preference:
        !nextPromo ? 'none' : nextEmail && nextWa ? 'both' : nextEmail ? 'email' : nextWa ? 'whatsapp' : 'none',
      updated_at: now,
    })
    .eq('customer_id', customerId);

  res.json({ ok: true });
});

authRouter.post('/unsubscribe', requireAuth, async (req: AuthenticatedRequest, res) => {
  const customerId = req.user!.id;
  const supabase = getSupabaseAdmin();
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
    .eq('customer_id', customerId);
  await supabase
    .from('customer_preferences')
    .update({ marketing_consent: false, communication_preference: 'none', updated_at: now })
    .eq('customer_id', customerId);

  res.json({ ok: true, message: 'You have been unsubscribed from all promotional messages.' });
});

authRouter.post('/reviews', requireAuth, async (req: AuthenticatedRequest, res) => {
  const customerId = req.user!.id;
  const feedbackType = ['review', 'complaint', 'suggestion'].includes(req.body?.feedback_type)
    ? (req.body.feedback_type as 'review' | 'complaint' | 'suggestion')
    : 'review';
  const orderId = req.body?.order_id ? Number(req.body.order_id) : null;
  const comment = String(req.body?.review_text || req.body?.comment || req.body?.description || '').trim();

  if (comment.length < 8 || comment.length > 800) {
    res.status(400).json({ error: 'Feedback message must be between 8 and 800 characters.' });
    return;
  }

  const supabase = getSupabaseAdmin();
  let verifiedOrder: { id: number; order_status: string } | null = null;
  if (orderId) {
    const { data: ord } = await supabase
      .from('orders')
      .select('id, order_status')
      .eq('id', orderId)
      .eq('customer_id', customerId)
      .maybeSingle();

    if (!ord) {
      res.status(403).json({ error: 'Selected order does not belong to your account.' });
      return;
    }
    verifiedOrder = ord;
  }

  if (feedbackType === 'complaint') {
    const subject = String(req.body?.subject || '').trim();
    const category = String(req.body?.category || 'Food Quality').trim();
    const severity = ['low', 'medium', 'high'].includes(req.body?.severity)
      ? req.body.severity
      : 'medium';

    if (subject.length < 3) {
      res.status(400).json({ error: 'Please enter a brief subject for your complaint.' });
      return;
    }

    const { data: created, error } = await supabase
      .from('complaints')
      .insert({
        customer_id: customerId,
        order_id: verifiedOrder?.id ?? null,
        customer_name: req.user!.name,
        customer_email: req.user!.email,
        customer_phone: req.user!.phone,
        category,
        subject,
        description: comment,
        severity,
        complaint_status: 'open',
        admin_notified_read: false,
      })
      .select('*')
      .single();

    if (error) {
      res.status(400).json({ error: error.message });
      return;
    }
    res.status(201).json({ type: 'complaint', record: created });
    return;
  }

  if (feedbackType === 'review') {
    if (!verifiedOrder || verifiedOrder.order_status !== 'Delivered') {
      res.status(400).json({
        error: 'Verified reviews require selecting one of your completed (Delivered) orders.',
      });
      return;
    }
    const { data: alreadyReviewed } = await supabase
      .from('reviews')
      .select('id')
      .eq('order_id', verifiedOrder.id)
      .eq('feedback_type', 'review')
      .maybeSingle();

    if (alreadyReviewed) {
      res.status(409).json({ error: 'You have already submitted a review for this order.' });
      return;
    }
  }

  const foodRating = Math.min(
    5,
    Math.max(1, Math.round(Number(req.body?.food_rating ?? req.body?.rating ?? 5)))
  );
  const experienceRating = Math.min(
    5,
    Math.max(1, Math.round(Number(req.body?.experience_rating ?? req.body?.rating ?? 5)))
  );
  const deliveryRating =
    req.body?.delivery_rating !== undefined &&
    req.body?.delivery_rating !== null &&
    req.body?.delivery_rating !== ''
      ? Math.min(5, Math.max(1, Math.round(Number(req.body.delivery_rating))))
      : null;

  const avgRating = deliveryRating
    ? Math.round((foodRating + deliveryRating + experienceRating) / 3)
    : Math.round((foodRating + experienceRating) / 2);

  const isPublicApproved = feedbackType === 'review';
  const { data: created, error } = await supabase
    .from('reviews')
    .insert({
      customer_id: customerId,
      order_id: verifiedOrder?.id ?? null,
      customer_name: req.user!.name,
      feedback_type: feedbackType,
      rating: avgRating,
      food_rating: foodRating,
      delivery_rating: deliveryRating,
      experience_rating: experienceRating,
      review_text: comment,
      is_approved: isPublicApproved,
    })
    .select('*')
    .single();

  if (error) {
    res.status(400).json({ error: error.message });
    return;
  }

  res.status(201).json({ type: feedbackType, record: created });
});

authRouter.get('/favorites', requireAuth, async (req: AuthenticatedRequest, res) => {
  const favoriteIds = await getCustomerFavoriteProductIds(req.user!.id);
  res.json({ favoriteIds });
});

authRouter.post('/favorites/:productId', requireAuth, async (req: AuthenticatedRequest, res) => {
  const productId = Number(req.params.productId);
  if (!Number.isFinite(productId) || productId <= 0) {
    res.status(400).json({ error: 'Invalid dish ID.' });
    return;
  }
  const mode = req.body?.mode === 'add' ? 'add' : req.body?.mode === 'remove' ? 'remove' : 'toggle';
  const result = await toggleCustomerFavoriteProduct(req.user!.id, productId, mode);
  res.json(result);
});

authRouter.delete('/favorites/:productId', requireAuth, async (req: AuthenticatedRequest, res) => {
  const productId = Number(req.params.productId);
  if (!Number.isFinite(productId) || productId <= 0) {
    res.status(400).json({ error: 'Invalid dish ID.' });
    return;
  }
  const result = await toggleCustomerFavoriteProduct(req.user!.id, productId, 'remove');
  res.json(result);
});
