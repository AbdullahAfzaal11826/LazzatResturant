import { Router } from 'express';
import { requireAdmin, type AuthenticatedRequest } from '../auth.ts';
import {
  awardBirthdayBonus,
  formatCustomerCode,
  getLoyaltySettings,
  getSegmentationRules,
  logCrmAudit,
  normalizePhoneNumber,
  recalculateCustomerCRM,
  syncAllCrmProfiles,
} from '../crm.ts';
import { dispatchChannelMessage, getMessagingProviderStatus } from '../messaging.ts';
import { getSupabaseAdmin } from '../supabase.ts';

export const crmRouter = Router();

crmRouter.use(requireAdmin);

interface CustomerJoinedRow {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  phone_normalized: string;
  role: string;
  avatar_url: string;
  date_of_birth: string | null;
  crm_notes: string;
  created_at: string;
  loyalty_accounts?:
    | { total_points?: number; available_points?: number; membership_level?: string }
    | { total_points?: number; available_points?: number; membership_level?: string }[]
    | null;
  customer_preferences?:
    | {
        favorite_category?: string;
        favorite_products?: string[];
        marketing_consent?: boolean;
        total_orders?: number;
        total_spending?: number;
        last_order_at?: string | null;
        preferred_payment_method?: string;
        segments?: string[];
      }
    | {
        favorite_category?: string;
        favorite_products?: string[];
        marketing_consent?: boolean;
        total_orders?: number;
        total_spending?: number;
        last_order_at?: string | null;
        preferred_payment_method?: string;
        segments?: string[];
      }[]
    | null;
  communication_preferences?:
    | {
        email_notifications?: boolean;
        whatsapp_notifications?: boolean;
        promotional_messages?: boolean;
        unsubscribed_at?: string | null;
      }
    | {
        email_notifications?: boolean;
        whatsapp_notifications?: boolean;
        promotional_messages?: boolean;
        unsubscribed_at?: string | null;
      }[]
    | null;
}

function unwrapOne<T>(val: T | T[] | null | undefined): T | null {
  if (!val) return null;
  return Array.isArray(val) ? val[0] || null : val;
}

function mapCustomerSummary(p: CustomerJoinedRow) {
  const loy = unwrapOne(p.loyalty_accounts);
  const pref = unwrapOne(p.customer_preferences);
  const comm = unwrapOne(p.communication_preferences);
  const totalOrders = Number(pref?.total_orders || 0);
  const totalSpending = Number(pref?.total_spending || 0);
  const segments = Array.isArray(pref?.segments) ? pref.segments : [];
  const favFoods = Array.isArray(pref?.favorite_products) ? pref.favorite_products : [];
  const consent = Boolean(comm?.promotional_messages) && !comm?.unsubscribed_at;

  return {
    id: p.id,
    customer_code: formatCustomerCode(p.id),
    full_name: p.full_name,
    email: p.email,
    phone: p.phone,
    phone_normalized: p.phone_normalized,
    avatar_url: p.avatar_url || '',
    date_of_birth: p.date_of_birth || '',
    crm_notes: p.crm_notes || '',
    membership_level: loy?.membership_level || 'Bronze',
    loyalty_points: Number(loy?.available_points || 0),
    lifetime_points: Number(loy?.total_points || 0),
    total_orders: totalOrders,
    total_spending: totalSpending,
    average_order_value: totalOrders > 0 ? Math.round(totalSpending / totalOrders) : 0,
    last_order_at: pref?.last_order_at || null,
    preferred_payment_method: pref?.preferred_payment_method || '',
    favourite_category: pref?.favorite_category || '',
    favourite_foods: favFoods,
    segments,
    marketing_consent: consent,
    created_at: p.created_at,
  };
}

// 1. CRM Dashboard Overview (100% real database records)
crmRouter.get('/dashboard', async (_req, res) => {
  const supabase = getSupabaseAdmin();
  const rules = await getSegmentationRules();
  const monthPrefix = new Date().toISOString().slice(0, 7);
  const todayMd = new Date().toISOString().slice(5, 10);

  const [{ data: profiles }, { data: orders }, { data: orderItems }, { data: complaints }] =
    await Promise.all([
      supabase
        .from('profiles')
        .select(
          'id, full_name, email, phone, date_of_birth, created_at, loyalty_accounts(*), customer_preferences(*), communication_preferences(*)'
        )
        .eq('role', 'customer'),
      supabase.from('orders').select('id, total_amount, order_status, payment_status'),
      supabase.from('order_items').select('order_id, product_name, quantity, total_price'),
      supabase.from('complaints').select('id, complaint_status, admin_notified_read'),
    ]);

  const customers = (profiles as CustomerJoinedRow[] | null || []).map(mapCustomerSummary);
  const totalRegisteredCustomers = customers.length;
  const newCustomersThisMonth = customers.filter((c) =>
    String(c.created_at).startsWith(monthPrefix)
  ).length;
  const inactiveCustomers = customers.filter((c) => c.segments.includes('inactive')).length;
  const activeCustomers = Math.max(0, totalRegisteredCustomers - inactiveCustomers);
  const returningCustomers = customers.filter((c) => c.total_orders >= 2).length;
  const customersWithOrders = customers.filter((c) => c.total_orders >= 1).length;

  const validOrders = (orders || []).filter(
    (o) => o.order_status !== 'Cancelled' && o.payment_status !== 'Refunded'
  );
  const validOrderIds = new Set(validOrders.map((o) => o.id));
  const totalCustomerSpending = validOrders.reduce((s, o) => s + Number(o.total_amount || 0), 0);
  const averageOrderValue =
    validOrders.length > 0 ? Math.round(totalCustomerSpending / validOrders.length) : 0;
  const customerRetentionRate =
    customersWithOrders > 0
      ? Math.round((returningCustomers / customersWithOrders) * 1000) / 10
      : 0;

  const mostLoyalCustomers = [...customers]
    .sort(
      (a, b) =>
        b.total_spending - a.total_spending ||
        b.total_orders - a.total_orders ||
        b.loyalty_points - a.loyalty_points
    )
    .slice(0, 8);

  const dishAgg = new Map<
    string,
    { name: string; total_qty: number; orderIds: Set<number>; total_revenue: number }
  >();
  for (const it of orderItems || []) {
    if (!validOrderIds.has(it.order_id)) continue;
    const prev = dishAgg.get(it.product_name) || {
      name: it.product_name,
      total_qty: 0,
      orderIds: new Set<number>(),
      total_revenue: 0,
    };
    prev.total_qty += Number(it.quantity || 0);
    prev.orderIds.add(it.order_id);
    prev.total_revenue += Number(it.total_price || 0);
    dishAgg.set(it.product_name, prev);
  }
  const mostPopularFoodItems = [...dishAgg.values()]
    .map((d) => ({
      name: d.name,
      total_qty: d.total_qty,
      order_count: d.orderIds.size,
      total_revenue: d.total_revenue,
    }))
    .sort((a, b) => b.total_qty - a.total_qty)
    .slice(0, 8);

  const openComplaints = (complaints || []).filter((c) => c.complaint_status !== 'resolved');
  const openComplaintsCount = openComplaints.length;
  const unreadComplaintsCount = openComplaints.filter((c) => !c.admin_notified_read).length;

  const todaysBirthdaysCount = customers.filter(
    (c) => c.date_of_birth && c.date_of_birth.slice(5, 10) === todayMd
  ).length;

  const segMap = new Map<string, number>();
  for (const c of customers) {
    for (const seg of c.segments) {
      segMap.set(seg, (segMap.get(seg) || 0) + 1);
    }
  }
  const segmentCounts = [...segMap.entries()].map(([segment_key, count]) => ({
    segment_key,
    count,
  }));

  res.json({
    totalRegisteredCustomers,
    activeCustomers,
    newCustomersThisMonth,
    returningCustomers,
    inactiveCustomers,
    totalCustomerSpending,
    totalCompletedOrActiveOrders: validOrders.length,
    averageOrderValue,
    customerRetentionRate,
    mostLoyalCustomers,
    mostPopularFoodItems,
    unreadComplaintsCount,
    openComplaintsCount,
    todaysBirthdaysCount,
    inactiveThresholdDays: rules.inactive_days,
    segmentCounts,
  });
});

// 2 & 3. Customer Profiles Directory + Search & Segmentation Filtering
crmRouter.get('/customers', async (req, res) => {
  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
  const segment = typeof req.query.segment === 'string' ? req.query.segment.trim() : 'all';
  const membership = typeof req.query.membership === 'string' ? req.query.membership.trim() : 'all';
  const minOrders = req.query.minOrders ? Number(req.query.minOrders) : null;
  const minSpending = req.query.minSpending ? Number(req.query.minSpending) : null;
  const lastOrderDays = req.query.lastOrderDays ? Number(req.query.lastOrderDays) : null;
  const favouriteFood =
    typeof req.query.favouriteFood === 'string' ? req.query.favouriteFood.trim().toLowerCase() : '';
  const registeredFrom =
    typeof req.query.registeredFrom === 'string' ? req.query.registeredFrom.trim() : '';
  const registeredTo =
    typeof req.query.registeredTo === 'string' ? req.query.registeredTo.trim() : '';

  const supabase = getSupabaseAdmin();
  const { data: profiles, error } = await supabase
    .from('profiles')
    .select(
      '*, loyalty_accounts(*), customer_preferences(*), communication_preferences(*)'
    )
    .eq('role', 'customer')
    .order('created_at', { ascending: false });

  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }

  let list = (profiles as CustomerJoinedRow[] | null || []).map(mapCustomerSummary);

  if (search) {
    list = list.filter(
      (c) =>
        c.full_name.toLowerCase().includes(search) ||
        c.email.toLowerCase().includes(search) ||
        c.phone.toLowerCase().includes(search) ||
        c.id.toLowerCase() === search ||
        c.customer_code.toLowerCase().includes(search)
    );
  }
  if (membership && membership !== 'all') {
    list = list.filter((c) => c.membership_level === membership);
  }
  if (segment && segment !== 'all') {
    list = list.filter((c) => c.segments.includes(segment));
  }
  if (minOrders !== null && Number.isFinite(minOrders) && minOrders > 0) {
    list = list.filter((c) => c.total_orders >= minOrders);
  }
  if (minSpending !== null && Number.isFinite(minSpending) && minSpending > 0) {
    list = list.filter((c) => c.total_spending >= minSpending);
  }
  if (lastOrderDays !== null && Number.isFinite(lastOrderDays) && lastOrderDays > 0) {
    const cutoff = Date.now() - Math.floor(lastOrderDays) * 24 * 60 * 60 * 1000;
    list = list.filter((c) => c.last_order_at && new Date(c.last_order_at).getTime() >= cutoff);
  }
  if (registeredFrom) {
    list = list.filter((c) => String(c.created_at).slice(0, 10) >= registeredFrom);
  }
  if (registeredTo) {
    list = list.filter((c) => String(c.created_at).slice(0, 10) <= registeredTo);
  }
  if (favouriteFood) {
    const { data: matchingItems } = await supabase
      .from('order_items')
      .select('orders!inner(customer_id, order_status)')
      .ilike('product_name', `%${favouriteFood}%`);
    const matchedCustIds = new Set<string>();
    for (const mi of matchingItems || []) {
      const ord = unwrapOne(
        (mi as { orders?: { customer_id?: string; order_status?: string } }).orders
      );
      if (ord?.customer_id && ord.order_status !== 'Cancelled') {
        matchedCustIds.add(ord.customer_id);
      }
    }
    list = list.filter((c) => matchedCustIds.has(c.id));
  }

  list.sort((a, b) => b.total_spending - a.total_spending);
  res.json(list);
});

// 2 & 4. Full 360° Customer Profile Details
crmRouter.get('/customers/:id', async (req, res) => {
  const customerId = req.params.id;
  const supabase = getSupabaseAdmin();

  const { data: profileRaw } = await supabase
    .from('profiles')
    .select('*, loyalty_accounts(*), customer_preferences(*), communication_preferences(*)')
    .eq('id', customerId)
    .maybeSingle();

  if (!profileRaw) {
    res.status(404).json({ error: 'Customer profile not found.' });
    return;
  }

  const profileSummary = mapCustomerSummary(profileRaw as CustomerJoinedRow);
  const commPrefs = unwrapOne((profileRaw as CustomerJoinedRow).communication_preferences);

  const [
    { data: savedAddresses },
    { data: ordersRaw },
    { data: reservationsById },
    { data: reservationsByEmail },
    { data: loyaltyTransactions },
    { data: feedback },
    { data: complaints },
    { data: communicationLogs },
  ] = await Promise.all([
    supabase
      .from('customer_addresses')
      .select('id, address_title, complete_address, city, delivery_instructions, is_default')
      .eq('customer_id', customerId),
    supabase
      .from('orders')
      .select('*, order_items(*, products(image_url, category_id, categories(name)))')
      .eq('customer_id', customerId)
      .order('id', { ascending: false }),
    supabase
      .from('reservations')
      .select('*')
      .eq('customer_id', customerId)
      .order('reservation_date', { ascending: false }),
    profileSummary.email
      ? supabase
          .from('reservations')
          .select('*')
          .ilike('email', profileSummary.email)
          .order('reservation_date', { ascending: false })
      : Promise.resolve({ data: [] }),
    supabase
      .from('loyalty_transactions')
      .select('*')
      .eq('customer_id', customerId)
      .order('id', { ascending: false })
      .limit(50),
    supabase.from('reviews').select('*').eq('customer_id', customerId).order('id', { ascending: false }),
    supabase
      .from('complaints')
      .select('*')
      .eq('customer_id', customerId)
      .order('id', { ascending: false }),
    supabase
      .from('communication_logs')
      .select('*')
      .eq('customer_id', customerId)
      .order('id', { ascending: false })
      .limit(30),
  ]);

  const orders = (ordersRaw || []).map((o) => {
    const { order_items, ...rest } = o as {
      order_items?: {
        products?: { image_url?: string; category_id?: number; categories?: { name?: string } | null } | null;
        [k: string]: unknown;
      }[];
      [k: string]: unknown;
    };
    return {
      ...rest,
      items: (order_items || []).map((it) => {
        const { products, ...itRest } = it;
        return {
          ...itRest,
          image_url: products?.image_url || '',
          category_name: products?.categories?.name || '',
        };
      }),
    };
  });

  // Order addresses
  const seenAddr = new Set<string>();
  const orderAddresses: { street: string; city: string }[] = [];
  for (const o of orders) {
    const addr = String((o as { delivery_address?: string }).delivery_address || '').trim();
    const city = String((o as { city?: string }).city || 'Lahore').trim();
    if (addr && !seenAddr.has(`${addr}|${city}`)) {
      seenAddr.add(`${addr}|${city}`);
      orderAddresses.push({ street: addr, city });
    }
  }

  // Favourite items, categories, payment preferences computed from non-cancelled orders
  const itemAgg = new Map<string, { name: string; image_url: string; total_qty: number; total_spent: number }>();
  const catAgg = new Map<string, { category_name: string; total_qty: number; total_spent: number }>();
  const payAgg = new Map<string, { payment_method: string; count: number; total_amount: number }>();

  for (const o of orders as {
    order_status: string;
    payment_method: string;
    total_amount: number;
    items: { product_name: string; image_url: string; category_name: string; quantity: number; total_price: number }[];
  }[]) {
    if (o.order_status === 'Cancelled') continue;
    const pPrev = payAgg.get(o.payment_method) || {
      payment_method: o.payment_method,
      count: 0,
      total_amount: 0,
    };
    pPrev.count += 1;
    pPrev.total_amount += Number(o.total_amount || 0);
    payAgg.set(o.payment_method, pPrev);

    for (const it of o.items) {
      const iPrev = itemAgg.get(it.product_name) || {
        name: it.product_name,
        image_url: it.image_url || '',
        total_qty: 0,
        total_spent: 0,
      };
      iPrev.total_qty += Number(it.quantity || 0);
      iPrev.total_spent += Number(it.total_price || 0);
      if (!iPrev.image_url && it.image_url) iPrev.image_url = it.image_url;
      itemAgg.set(it.product_name, iPrev);

      if (it.category_name) {
        const cPrev = catAgg.get(it.category_name) || {
          category_name: it.category_name,
          total_qty: 0,
          total_spent: 0,
        };
        cPrev.total_qty += Number(it.quantity || 0);
        cPrev.total_spent += Number(it.total_price || 0);
        catAgg.set(it.category_name, cPrev);
      }
    }
  }

  // Merge reservations by id & email
  const resMap = new Map<number, Record<string, unknown>>();
  for (const r of [...(reservationsById || []), ...(reservationsByEmail || [])]) {
    resMap.set(r.id, r);
  }

  res.json({
    profile: {
      ...profileSummary,
      email_notifications: Boolean(commPrefs?.email_notifications ?? true),
      whatsapp_notifications: Boolean(commPrefs?.whatsapp_notifications ?? true),
      promotional_messages: Boolean(commPrefs?.promotional_messages ?? false),
      unsubscribed_at: commPrefs?.unsubscribed_at || null,
    },
    savedAddresses: savedAddresses || [],
    orderAddresses,
    orders,
    favouriteItems: [...itemAgg.values()].sort((a, b) => b.total_qty - a.total_qty).slice(0, 6),
    favouriteCategories: [...catAgg.values()].sort((a, b) => b.total_qty - a.total_qty),
    paymentPreferences: [...payAgg.values()].sort((a, b) => b.count - a.count),
    reservations: [...resMap.values()],
    loyaltyTransactions: loyaltyTransactions || [],
    feedback: feedback || [],
    complaints: complaints || [],
    communicationLogs: communicationLogs || [],
  });
});

// Update customer profile CRM notes, DOB, or adjust loyalty points
crmRouter.patch('/customers/:id', async (req: AuthenticatedRequest, res) => {
  const customerId = req.params.id;
  const supabase = getSupabaseAdmin();

  const { data: existing } = await supabase
    .from('profiles')
    .select('id, full_name, crm_notes, date_of_birth')
    .eq('id', customerId)
    .maybeSingle();

  if (!existing) {
    res.status(404).json({ error: 'Customer not found.' });
    return;
  }

  const { crm_notes, date_of_birth, point_adjustment, adjustment_reason } = req.body || {};

  if (crm_notes !== undefined || date_of_birth !== undefined) {
    const patch: Record<string, unknown> = {};
    if (crm_notes !== undefined) patch.crm_notes = String(crm_notes).trim().slice(0, 1000);
    if (date_of_birth !== undefined) patch.date_of_birth = date_of_birth ? String(date_of_birth).trim() : null;
    await supabase.from('profiles').update(patch).eq('id', customerId);
    await logCrmAudit(req.user!, 'update_customer_profile', 'profile', customerId, {
      updatedNotes: crm_notes !== undefined,
      updatedDob: date_of_birth !== undefined,
    });
  }

  if (point_adjustment !== undefined && Number(point_adjustment) !== 0) {
    const delta = Math.round(Number(point_adjustment));
    if (!Number.isFinite(delta)) {
      res.status(400).json({ error: 'Invalid point adjustment.' });
      return;
    }

    const { data: loyAcc } = await supabase
      .from('loyalty_accounts')
      .select('total_points, available_points')
      .eq('customer_id', customerId)
      .maybeSingle();

    const curAvail = Number(loyAcc?.available_points || 0);
    const curTotal = Number(loyAcc?.total_points || 0);
    const nextAvail = Math.max(0, curAvail + delta);
    const actualDelta = nextAvail - curAvail;
    const nextTotal = actualDelta > 0 ? curTotal + actualDelta : curTotal;
    const reason = String(adjustment_reason || 'Manual administrator loyalty adjustment').trim();
    const key = `admin-adj-${customerId}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    await supabase.from('loyalty_transactions').insert({
      customer_id: customerId,
      order_id: null,
      points: actualDelta,
      transaction_type: 'admin_adjustment',
      description: reason,
      idempotency_key: key,
      created_by: req.user!.id,
    });

    await supabase.from('loyalty_accounts').upsert(
      {
        customer_id: customerId,
        available_points: nextAvail,
        total_points: nextTotal,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'customer_id' }
    );

    await logCrmAudit(req.user!, 'adjust_loyalty_points', 'loyalty_account', customerId, {
      delta: actualDelta,
      reason,
    });
  }

  await recalculateCustomerCRM(customerId);
  res.json({ ok: true });
});

// 3. Segmentation Rules & Counts
crmRouter.get('/segmentation', async (_req, res) => {
  const supabase = getSupabaseAdmin();
  const [rules, { data: prefs }] = await Promise.all([
    getSegmentationRules(),
    supabase.from('customer_preferences').select('segments'),
  ]);

  const segMap = new Map<string, number>();
  for (const row of prefs || []) {
    const segs = Array.isArray(row.segments) ? row.segments : [];
    for (const s of segs) {
      segMap.set(s, (segMap.get(s) || 0) + 1);
    }
  }
  const counts = [...segMap.entries()].map(([segment_key, count]) => ({ segment_key, count }));
  res.json({ rules, counts });
});

crmRouter.patch('/segmentation', async (req: AuthenticatedRequest, res) => {
  const current = await getSegmentationRules();
  const b = req.body || {};
  const supabase = getSupabaseAdmin();

  const { data: updated, error } = await supabase
    .from('crm_segmentation_rules')
    .update({
      new_customer_days: Math.max(1, Math.round(Number(b.new_customer_days ?? current.new_customer_days))),
      regular_min_orders: Math.max(1, Math.round(Number(b.regular_min_orders ?? current.regular_min_orders))),
      loyal_min_orders: Math.max(2, Math.round(Number(b.loyal_min_orders ?? current.loyal_min_orders))),
      high_spending_min_pkr: Math.max(
        500,
        Math.round(Number(b.high_spending_min_pkr ?? current.high_spending_min_pkr))
      ),
      inactive_days: Math.max(7, Math.round(Number(b.inactive_days ?? current.inactive_days))),
      updated_at: new Date().toISOString(),
    })
    .eq('id', 1)
    .select('*')
    .single();

  if (error) {
    res.status(400).json({ error: error.message });
    return;
  }

  await syncAllCrmProfiles();
  await logCrmAudit(req.user!, 'update_segmentation_rules', 'crm_segmentation_rules', 1, b);
  res.json({ rules: updated });
});

// 5. Loyalty Settings & Ledger
crmRouter.get('/loyalty', async (_req, res) => {
  const supabase = getSupabaseAdmin();
  const [settings, { data: txRows }, { data: accRows }] = await Promise.all([
    getLoyaltySettings(),
    supabase
      .from('loyalty_transactions')
      .select('*, profiles!loyalty_transactions_customer_id_fkey(full_name, email), orders(order_number)')
      .order('id', { ascending: false })
      .limit(100),
    supabase.from('loyalty_accounts').select('membership_level, available_points'),
  ]);

  const transactions = (txRows || []).map((t) => {
    const row = t as {
      profiles?: { full_name?: string; email?: string } | null;
      orders?: { order_number?: string } | null;
      [k: string]: unknown;
    };
    const { profiles, orders, ...rest } = row;
    return {
      ...rest,
      full_name: profiles?.full_name || 'Guest',
      email: profiles?.email || '',
      order_number: orders?.order_number || null,
    };
  });

  const tierMap = new Map<string, { membership_level: string; count: number; total_points: number }>();
  for (const a of accRows || []) {
    const prev = tierMap.get(a.membership_level) || {
      membership_level: a.membership_level,
      count: 0,
      total_points: 0,
    };
    prev.count += 1;
    prev.total_points += Number(a.available_points || 0);
    tierMap.set(a.membership_level, prev);
  }

  res.json({ settings, transactions, tierDistribution: [...tierMap.values()] });
});

crmRouter.patch('/loyalty', async (req: AuthenticatedRequest, res) => {
  const cur = await getLoyaltySettings();
  const b = req.body || {};
  const supabase = getSupabaseAdmin();

  const { data: updated, error } = await supabase
    .from('loyalty_settings')
    .update({
      points_per_100_pkr: Math.max(1, Math.round(Number(b.points_per_100_pkr ?? cur.points_per_100_pkr))),
      point_redemption_value_pkr: Math.max(
        1,
        Math.round(Number(b.point_redemption_value_pkr ?? cur.point_redemption_value_pkr))
      ),
      min_redeem_points: Math.max(1, Math.round(Number(b.min_redeem_points ?? cur.min_redeem_points))),
      max_redeem_percent: Math.min(
        100,
        Math.max(5, Math.round(Number(b.max_redeem_percent ?? cur.max_redeem_percent)))
      ),
      birthday_bonus_points: Math.max(
        0,
        Math.round(Number(b.birthday_bonus_points ?? cur.birthday_bonus_points))
      ),
      returning_bonus_points: Math.max(
        0,
        Math.round(Number(b.returning_bonus_points ?? cur.returning_bonus_points))
      ),
      silver_min_spending: Math.max(
        0,
        Math.round(Number(b.silver_min_spending ?? cur.silver_min_spending))
      ),
      silver_min_orders: Math.max(1, Math.round(Number(b.silver_min_orders ?? cur.silver_min_orders))),
      gold_min_spending: Math.max(0, Math.round(Number(b.gold_min_spending ?? cur.gold_min_spending))),
      gold_min_orders: Math.max(1, Math.round(Number(b.gold_min_orders ?? cur.gold_min_orders))),
      vip_min_spending: Math.max(0, Math.round(Number(b.vip_min_spending ?? cur.vip_min_spending))),
      vip_min_orders: Math.max(1, Math.round(Number(b.vip_min_orders ?? cur.vip_min_orders))),
      updated_at: new Date().toISOString(),
    })
    .eq('id', 1)
    .select('*')
    .single();

  if (error) {
    res.status(400).json({ error: error.message });
    return;
  }

  await syncAllCrmProfiles();
  await logCrmAudit(req.user!, 'update_loyalty_rules', 'loyalty_settings', 1, b);
  res.json({ settings: updated });
});

// 6. Personalized Promotions & Coupons
crmRouter.get('/coupons', async (_req, res) => {
  const supabase = getSupabaseAdmin();
  const { data } = await supabase
    .from('coupons')
    .select('*, profiles(full_name), products(name), categories(name)')
    .order('id', { ascending: false });

  const formatted = (data || []).map((c) => {
    const row = c as {
      profiles?: { full_name?: string } | null;
      products?: { name?: string } | null;
      categories?: { name?: string } | null;
      [k: string]: unknown;
    };
    const { profiles, products, categories, ...rest } = row;
    return {
      ...rest,
      target_customer_name: profiles?.full_name || null,
      target_product_name: products?.name || null,
      target_category_name: categories?.name || null,
    };
  });
  res.json(formatted);
});

crmRouter.post('/coupons', async (req: AuthenticatedRequest, res) => {
  const {
    code,
    title,
    discount_type,
    discount_value,
    minimum_order_amount,
    min_order,
    maximum_discount,
    start_date,
    expiry_date,
    expires_at,
    usage_limit,
    per_customer_limit,
    eligibility_type,
    target_customer_id,
    target_product_id,
    target_category_id,
    is_active,
  } = req.body || {};

  const cleanCode = String(code || '').trim().toUpperCase();
  if (cleanCode.length < 3) {
    res.status(400).json({ error: 'Coupon code must be at least 3 characters.' });
    return;
  }

  const allowedEligibility = [
    'all',
    'new_customer',
    'returning',
    'vip',
    'gold_plus',
    'birthday',
    'specific_customer',
    'category_dish',
  ];
  const cleanEligibility = allowedEligibility.includes(eligibility_type) ? eligibility_type : 'all';

  const supabase = getSupabaseAdmin();
  const { data: created, error } = await supabase
    .from('coupons')
    .insert({
      code: cleanCode,
      title: String(title || cleanCode).trim(),
      discount_type: discount_type === 'fixed' ? 'fixed' : 'percentage',
      discount_value: Math.max(1, Math.round(Number(discount_value))),
      minimum_order_amount: Math.max(0, Math.round(Number(minimum_order_amount ?? min_order ?? 0))),
      maximum_discount: maximum_discount ? Math.max(0, Math.round(Number(maximum_discount))) : null,
      start_date: start_date || null,
      expiry_date: expiry_date || expires_at || null,
      usage_limit: usage_limit ? Math.max(1, Math.round(Number(usage_limit))) : null,
      per_customer_limit:
        per_customer_limit !== undefined ? Math.max(0, Math.round(Number(per_customer_limit))) : 1,
      eligibility_type: cleanEligibility,
      target_customer_id: target_customer_id ? String(target_customer_id) : null,
      target_product_id: target_product_id ? Number(target_product_id) : null,
      target_category_id: target_category_id ? Number(target_category_id) : null,
      is_active: is_active === false ? false : true,
    })
    .select('*')
    .single();

  if (error) {
    res.status(400).json({ error: error.message });
    return;
  }

  await logCrmAudit(req.user!, 'create_crm_coupon', 'coupon', String(created.id), {
    code: cleanCode,
    eligibility: cleanEligibility,
  });
  res.status(201).json(created);
});

crmRouter.patch('/coupons/:id', async (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  const supabase = getSupabaseAdmin();
  const { data: existing } = await supabase.from('coupons').select('*').eq('id', id).maybeSingle();
  if (!existing) {
    res.status(404).json({ error: 'Coupon not found.' });
    return;
  }

  const b = req.body || {};
  const { data: updated, error } = await supabase
    .from('coupons')
    .update({
      is_active: b.is_active !== undefined ? Boolean(b.is_active) : existing.is_active,
      title: b.title !== undefined ? String(b.title).trim() : existing.title,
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
      usage_limit:
        b.usage_limit !== undefined ? (b.usage_limit ? Number(b.usage_limit) : null) : existing.usage_limit,
      per_customer_limit:
        b.per_customer_limit !== undefined ? Number(b.per_customer_limit) : existing.per_customer_limit,
      eligibility_type:
        b.eligibility_type !== undefined ? String(b.eligibility_type) : existing.eligibility_type,
    })
    .eq('id', id)
    .select('*')
    .single();

  if (error) {
    res.status(400).json({ error: error.message });
    return;
  }
  await logCrmAudit(req.user!, 'update_crm_coupon', 'coupon', id, b);
  res.json(updated);
});

crmRouter.delete('/coupons/:id', async (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  const supabase = getSupabaseAdmin();
  const { error } = await supabase.from('coupons').delete().eq('id', id);
  if (error) {
    res.status(400).json({ error: error.message });
    return;
  }
  await logCrmAudit(req.user!, 'delete_crm_coupon', 'coupon', id);
  res.json({ ok: true });
});

// 7. Customer Communication & Official Integrations
crmRouter.get('/communications', async (_req, res) => {
  const supabase = getSupabaseAdmin();
  const providerStatus = getMessagingProviderStatus();

  const [{ data: campaigns }, { data: rawLogs }, { data: commPrefs }] = await Promise.all([
    supabase.from('marketing_campaigns').select('*').order('id', { ascending: false }).limit(40),
    supabase
      .from('communication_logs')
      .select('*, profiles(full_name)')
      .order('id', { ascending: false })
      .limit(80),
    supabase
      .from('communication_preferences')
      .select('promotional_messages, unsubscribed_at'),
  ]);

  const logs = (rawLogs || []).map((l) => {
    const row = l as { profiles?: { full_name?: string } | null; [k: string]: unknown };
    const { profiles, ...rest } = row;
    return { ...rest, customer_name: profiles?.full_name || 'Guest' };
  });

  const total_profiles = (commPrefs || []).length;
  const opted_in_marketing = (commPrefs || []).filter(
    (c) => c.promotional_messages && !c.unsubscribed_at
  ).length;
  const unsubscribed_count = (commPrefs || []).filter((c) => Boolean(c.unsubscribed_at)).length;

  res.json({
    providerStatus,
    campaigns: campaigns || [],
    logs,
    consentStats: {
      total_profiles,
      opted_in_marketing,
      unsubscribed_count,
    },
  });
});

crmRouter.post('/communications/send', async (req: AuthenticatedRequest, res) => {
  const {
    title,
    message_type,
    channel,
    segment_filter,
    customer_id,
    subject,
    message_body,
    coupon_code,
  } = req.body || {};

  if (!message_body || String(message_body).trim().length < 5) {
    res.status(400).json({ error: 'Message content is required.' });
    return;
  }
  if (!['email', 'whatsapp'].includes(channel)) {
    res.status(400).json({ error: 'Channel must be email or whatsapp.' });
    return;
  }

  const supabase = getSupabaseAdmin();
  let targets: { id: string; full_name: string; email: string; phone: string }[] = [];

  if (customer_id) {
    const { data: row } = await supabase
      .from('profiles')
      .select('id, full_name, email, phone')
      .eq('id', String(customer_id))
      .maybeSingle();
    if (row) targets = [row];
  } else {
    const { data: allRows } = await supabase
      .from('profiles')
      .select('id, full_name, email, phone, customer_preferences(segments)')
      .eq('role', 'customer');

    const rows = allRows || [];
    if (segment_filter && segment_filter !== 'all') {
      targets = rows.filter((r) => {
        const pref = unwrapOne(
          (r as { customer_preferences?: { segments?: string[] } | { segments?: string[] }[] | null })
            .customer_preferences
        );
        return Array.isArray(pref?.segments) && pref.segments.includes(String(segment_filter));
      });
    } else {
      targets = rows;
    }
  }

  const validTypes = [
    'email_promotion',
    'whatsapp_promotion',
    'special_offer',
    'birthday',
    'reengagement',
    'order_notification',
    'reservation_confirmation',
  ];
  const msgType = validTypes.includes(message_type)
    ? message_type
    : channel === 'email'
    ? 'email_promotion'
    : 'whatsapp_promotion';

  const { data: campaignRow, error: campErr } = await supabase
    .from('marketing_campaigns')
    .insert({
      title: String(title || subject || 'Lazat Guest Communication').trim(),
      message_type: msgType,
      channel,
      segment_filter: customer_id ? `customer:${customer_id}` : String(segment_filter || 'all'),
      subject: String(subject || '').trim(),
      message_body: String(message_body).trim(),
      coupon_code: String(coupon_code || '').trim().toUpperCase(),
      total_targeted: targets.length,
      created_by: req.user!.id,
    })
    .select('*')
    .single();

  if (campErr || !campaignRow) {
    res.status(400).json({ error: campErr?.message || 'Unable to create campaign.' });
    return;
  }

  let sentCount = 0;
  let skippedNoConsent = 0;
  let failedCount = 0;
  let notConfiguredCount = 0;

  for (const t of targets) {
    const personalizedBody = String(message_body)
      .replace(/\{name\}/gi, t.full_name)
      .replace(/\{coupon\}/gi, String(coupon_code || '').trim().toUpperCase());

    const result = await dispatchChannelMessage({
      campaignId: campaignRow.id,
      customerId: t.id,
      channel,
      messageType: msgType,
      recipient: channel === 'email' ? t.email : t.phone,
      subject: String(subject || title || 'Lazat Restaurant').trim(),
      body: personalizedBody,
    });

    if (result.status === 'sent') sentCount++;
    else if (result.status === 'skipped_no_consent') skippedNoConsent++;
    else if (result.status === 'provider_not_configured') notConfiguredCount++;
    else failedCount++;
  }

  const finalStatus =
    notConfiguredCount > 0 && sentCount === 0 ? 'provider_not_configured' : 'completed';

  const { data: updatedCamp } = await supabase
    .from('marketing_campaigns')
    .update({
      sent_count: sentCount,
      skipped_no_consent: skippedNoConsent,
      failed_count: failedCount,
      not_configured_count: notConfiguredCount,
      status: finalStatus,
    })
    .eq('id', campaignRow.id)
    .select('*')
    .single();

  await logCrmAudit(req.user!, 'send_crm_communication', 'marketing_campaign', campaignRow.id, {
    channel,
    targeted: targets.length,
    sentCount,
    skippedNoConsent,
    notConfiguredCount,
  });

  res.status(201).json({
    campaign: updatedCamp,
    providerStatus: getMessagingProviderStatus(),
  });
});

// 8. Customer Feedback & Complaints Management
crmRouter.get('/feedback', async (req, res) => {
  const typeFilter = typeof req.query.type === 'string' ? req.query.type : 'all';
  const statusFilter = typeof req.query.status === 'string' ? req.query.status : 'all';

  const supabase = getSupabaseAdmin();
  let revQ = supabase
    .from('reviews')
    .select(
      '*, orders(order_number), profiles!reviews_customer_id_fkey(full_name, loyalty_accounts(membership_level))'
    )
    .order('id', { ascending: false })
    .limit(120);

  if (typeFilter !== 'all' && typeFilter !== 'complaint') {
    revQ = revQ.eq('feedback_type', typeFilter);
  }

  let compQ = supabase
    .from('complaints')
    .select(
      '*, orders(order_number), profiles!complaints_customer_id_fkey(loyalty_accounts(membership_level))'
    )
    .order('id', { ascending: false })
    .limit(120);

  if (statusFilter !== 'all') {
    compQ = compQ.eq('complaint_status', statusFilter);
  }

  const [{ data: rawReviews }, { data: rawComplaints }, { data: allComplaints }, { data: reviewScores }] =
    await Promise.all([
      revQ,
      compQ,
      supabase.from('complaints').select('category, complaint_status'),
      supabase
        .from('reviews')
        .select('food_rating, delivery_rating, experience_rating')
        .eq('feedback_type', 'review'),
    ]);

  const feedbackRows = (rawReviews || []).map((r) => {
    const row = r as {
      orders?: { order_number?: string } | null;
      profiles?: { full_name?: string; loyalty_accounts?: { membership_level?: string } | null } | null;
      [k: string]: unknown;
    };
    const { orders, profiles, ...rest } = row;
    return {
      ...rest,
      order_number: orders?.order_number || null,
      profile_name: profiles?.full_name || '',
      membership_level: unwrapOne(profiles?.loyalty_accounts)?.membership_level || 'Bronze',
    };
  });

  const complaints = (rawComplaints || []).map((c) => {
    const row = c as {
      orders?: { order_number?: string } | null;
      profiles?: { loyalty_accounts?: { membership_level?: string } | null } | null;
      [k: string]: unknown;
    };
    const { orders, profiles, ...rest } = row;
    return {
      ...rest,
      order_number: orders?.order_number || null,
      membership_level: unwrapOne(profiles?.loyalty_accounts)?.membership_level || 'Bronze',
    };
  });

  const catCounts = new Map<string, { category: string; total_count: number; open_count: number }>();
  for (const c of allComplaints || []) {
    const prev = catCounts.get(c.category) || {
      category: c.category,
      total_count: 0,
      open_count: 0,
    };
    prev.total_count += 1;
    if (c.complaint_status !== 'resolved') prev.open_count += 1;
    catCounts.set(c.category, prev);
  }
  const repeatedProblems = [...catCounts.values()].sort((a, b) => b.total_count - a.total_count);

  const scores = reviewScores || [];
  const avg = (vals: number[]) =>
    vals.length > 0 ? Math.round((vals.reduce((s, v) => s + v, 0) / vals.length) * 100) / 100 : null;

  const ratingAverages = {
    avg_food_rating: avg(scores.map((s) => s.food_rating)),
    avg_delivery_rating: avg(
      scores.map((s) => s.delivery_rating).filter((v): v is number => v !== null)
    ),
    avg_experience_rating: avg(scores.map((s) => s.experience_rating)),
    total_reviews: scores.length,
  };

  res.json({
    feedbackRows,
    complaints,
    repeatedProblems,
    ratingAverages,
  });
});

crmRouter.patch('/feedback/:id', async (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  const { is_approved, admin_response } = req.body || {};
  const supabase = getSupabaseAdmin();

  const { data: existing } = await supabase.from('reviews').select('*').eq('id', id).maybeSingle();
  if (!existing) {
    res.status(404).json({ error: 'Feedback entry not found.' });
    return;
  }

  const responseText =
    admin_response !== undefined ? String(admin_response).trim() : existing.admin_response;

  const { data: updated, error } = await supabase
    .from('reviews')
    .update({
      is_approved: is_approved !== undefined ? Boolean(is_approved) : existing.is_approved,
      admin_response: responseText,
      ...(responseText ? { responded_at: new Date().toISOString(), responded_by: req.user!.id } : {}),
    })
    .eq('id', id)
    .select('*')
    .single();

  if (error) {
    res.status(400).json({ error: error.message });
    return;
  }

  await logCrmAudit(req.user!, 'update_feedback', 'review', id, { is_approved });
  res.json(updated);
});

crmRouter.patch('/complaints/:id', async (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  const { complaint_status, status, admin_response, admin_notified_read } = req.body || {};
  const supabase = getSupabaseAdmin();

  const { data: existing } = await supabase.from('complaints').select('*').eq('id', id).maybeSingle();
  if (!existing) {
    res.status(404).json({ error: 'Complaint not found.' });
    return;
  }

  const candidateStatus = complaint_status || status;
  const nextStatus = ['open', 'in_review', 'resolved'].includes(candidateStatus)
    ? candidateStatus
    : existing.complaint_status;

  const { data: updated, error } = await supabase
    .from('complaints')
    .update({
      complaint_status: nextStatus,
      admin_response:
        admin_response !== undefined ? String(admin_response).trim() : existing.admin_response,
      admin_notified_read:
        admin_notified_read !== undefined ? Boolean(admin_notified_read) : true,
      responded_by: req.user!.id,
      ...(nextStatus === 'resolved'
        ? { resolved_at: existing.resolved_at || new Date().toISOString() }
        : {}),
    })
    .eq('id', id)
    .select('*')
    .single();

  if (error) {
    res.status(400).json({ error: error.message });
    return;
  }

  await logCrmAudit(req.user!, 'update_complaint', 'complaint', id, {
    complaint_status: nextStatus,
  });
  res.json(updated);
});

// 9. Customer Analytics with real DB queries & date filters
crmRouter.get('/analytics', async (req, res) => {
  const from = typeof req.query.from === 'string' && req.query.from ? req.query.from : '';
  const to = typeof req.query.to === 'string' && req.query.to ? req.query.to : '';

  const supabase = getSupabaseAdmin();

  let profQ = supabase
    .from('profiles')
    .select('id, full_name, email, created_at, loyalty_accounts(membership_level, available_points), customer_preferences(total_orders)')
    .eq('role', 'customer');
  if (from) profQ = profQ.gte('created_at', `${from}T00:00:00Z`);
  if (to) profQ = profQ.lte('created_at', `${to}T23:59:59Z`);

  let ordQ = supabase
    .from('orders')
    .select('id, customer_id, total_amount, created_at, order_items(product_name, quantity, total_price)')
    .neq('order_status', 'Cancelled')
    .neq('payment_status', 'Refunded');
  if (from) ordQ = ordQ.gte('created_at', `${from}T00:00:00Z`);
  if (to) ordQ = ordQ.lte('created_at', `${to}T23:59:59Z`);

  const [{ data: rangeProfiles }, { data: allCustomers }, { data: orders }] = await Promise.all([
    profQ,
    supabase
      .from('profiles')
      .select('id, full_name, email, loyalty_accounts(membership_level, available_points), customer_preferences(total_orders)')
      .eq('role', 'customer'),
    ordQ,
  ]);

  const custDayMap = new Map<string, number>();
  for (const p of rangeProfiles || []) {
    const day = String(p.created_at).slice(0, 10);
    custDayMap.set(day, (custDayMap.get(day) || 0) + 1);
  }
  const newCustomersOverTime = [...custDayMap.entries()]
    .map(([day, count]) => ({ day, count }))
    .sort((a, b) => a.day.localeCompare(b.day));

  const spendDayMap = new Map<string, { day: string; orders: number; revenue: number }>();
  const dishMap = new Map<string, { name: string; total_qty: number; total_revenue: number }>();
  const custSpendMap = new Map<string, { orders_in_range: number; spend_in_range: number }>();

  let totalRevenueInRange = 0;
  const orderList = orders || [];
  for (const o of orderList) {
    const amt = Number(o.total_amount || 0);
    totalRevenueInRange += amt;
    const day = String(o.created_at).slice(0, 10);
    const dPrev = spendDayMap.get(day) || { day, orders: 0, revenue: 0 };
    dPrev.orders += 1;
    dPrev.revenue += amt;
    spendDayMap.set(day, dPrev);

    if (o.customer_id) {
      const cPrev = custSpendMap.get(o.customer_id) || { orders_in_range: 0, spend_in_range: 0 };
      cPrev.orders_in_range += 1;
      cPrev.spend_in_range += amt;
      custSpendMap.set(o.customer_id, cPrev);
    }

    const items = (o as { order_items?: { product_name: string; quantity: number; total_price: number }[] })
      .order_items;
    for (const it of items || []) {
      const prev = dishMap.get(it.product_name) || {
        name: it.product_name,
        total_qty: 0,
        total_revenue: 0,
      };
      prev.total_qty += Number(it.quantity || 0);
      prev.total_revenue += Number(it.total_price || 0);
      dishMap.set(it.product_name, prev);
    }
  }

  const spendingTrends = [...spendDayMap.values()]
    .map((d) => ({
      ...d,
      avg_order_value: d.orders > 0 ? Math.round(d.revenue / d.orders) : 0,
    }))
    .sort((a, b) => a.day.localeCompare(b.day));

  const popularDishes = [...dishMap.values()]
    .sort((a, b) => b.total_qty - a.total_qty)
    .slice(0, 10);

  const customerIndex = new Map((allCustomers || []).map((c) => [c.id, c]));
  const highestSpendingCustomers = [...custSpendMap.entries()]
    .map(([cid, stats]) => {
      const c = customerIndex.get(cid);
      const loy = unwrapOne(
        (c as { loyalty_accounts?: { membership_level?: string; available_points?: number } })
          ?.loyalty_accounts
      );
      return {
        id: cid,
        full_name: c?.full_name || 'Guest',
        email: c?.email || '',
        membership_level: loy?.membership_level || 'Bronze',
        orders_in_range: stats.orders_in_range,
        spend_in_range: stats.spend_in_range,
        loyalty_points: Number(loy?.available_points || 0),
      };
    })
    .sort((a, b) => b.spend_in_range - a.spend_in_range)
    .slice(0, 10);

  let oneTime = 0;
  let returning = 0;
  let zeroOrders = 0;
  const freqBuckets = new Map<string, number>([
    ['0 orders', 0],
    ['1 order', 0],
    ['2-4 orders', 0],
    ['5-9 orders', 0],
    ['10+ orders', 0],
  ]);

  for (const c of allCustomers || []) {
    const pref = unwrapOne(
      (c as { customer_preferences?: { total_orders?: number } }).customer_preferences
    );
    const n = Number(pref?.total_orders || 0);
    if (n === 0) {
      zeroOrders++;
      freqBuckets.set('0 orders', (freqBuckets.get('0 orders') || 0) + 1);
    } else if (n === 1) {
      oneTime++;
      freqBuckets.set('1 order', (freqBuckets.get('1 order') || 0) + 1);
    } else {
      returning++;
      if (n <= 4) freqBuckets.set('2-4 orders', (freqBuckets.get('2-4 orders') || 0) + 1);
      else if (n <= 9) freqBuckets.set('5-9 orders', (freqBuckets.get('5-9 orders') || 0) + 1);
      else freqBuckets.set('10+ orders', (freqBuckets.get('10+ orders') || 0) + 1);
    }
  }

  res.json({
    newCustomersOverTime,
    spendingTrends,
    popularDishes,
    highestSpendingCustomers,
    returningBreakdown: { oneTime, returning, zeroOrders },
    orderFrequency: [...freqBuckets.entries()].map(([bucket, customers]) => ({ bucket, customers })),
    averageOrderValue:
      orderList.length > 0 ? Math.round(totalRevenueInRange / orderList.length) : 0,
    totalRevenueInRange,
    totalOrdersInRange: orderList.length,
  });
});

// 10. CRM Automation Triggers & Real-Time Queues
crmRouter.get('/automations', async (_req, res) => {
  const supabase = getSupabaseAdmin();
  const [rules, loyalty] = await Promise.all([getSegmentationRules(), getLoyaltySettings()]);
  const todayMd = new Date().toISOString().slice(5, 10);
  const year = new Date().getFullYear();

  const [{ data: profiles }, { data: bdayTx }, { data: unreadComplaints }] = await Promise.all([
    supabase
      .from('profiles')
      .select('id, full_name, email, phone, date_of_birth, created_at, loyalty_accounts(*), customer_preferences(*), communication_preferences(*)')
      .eq('role', 'customer'),
    supabase
      .from('loyalty_transactions')
      .select('idempotency_key')
      .like('idempotency_key', `birthday-%-${year}`),
    supabase
      .from('complaints')
      .select('id, customer_name, category, subject, severity, complaint_status, created_at')
      .neq('complaint_status', 'resolved')
      .order('id', { ascending: false })
      .limit(20),
  ]);

  const awardedKeys = new Set((bdayTx || []).map((t) => t.idempotency_key));
  const customers = (profiles as CustomerJoinedRow[] | null || []).map(mapCustomerSummary);

  const birthdaysToday = customers
    .filter((c) => c.date_of_birth && c.date_of_birth.slice(5, 10) === todayMd)
    .map((c) => ({
      id: c.id,
      full_name: c.full_name,
      email: c.email,
      phone: c.phone,
      date_of_birth: c.date_of_birth,
      membership_level: c.membership_level,
      bonus_awarded_this_year: awardedKeys.has(`birthday-${c.id}-${year}`) ? 1 : 0,
    }));

  const inactiveCustomers = customers
    .filter((c) => c.segments.includes('inactive'))
    .sort((a, b) => b.total_spending - a.total_spending)
    .slice(0, 25);

  const vipCustomers = customers
    .filter((c) => c.membership_level === 'VIP')
    .sort((a, b) => b.total_spending - a.total_spending);

  res.json({
    rules,
    loyalty,
    birthdaysToday,
    inactiveCustomers,
    vipCustomers,
    unreadComplaints: unreadComplaints || [],
  });
});

crmRouter.post('/automations/birthday-bonus', async (req: AuthenticatedRequest, res) => {
  const customerId = String(req.body?.customer_id || '').trim();
  if (!customerId) {
    res.status(400).json({ error: 'Customer ID is required.' });
    return;
  }
  const result = await awardBirthdayBonus(customerId, req.user!.id);
  if (!result.awarded) {
    res.status(400).json({ error: result.reason || 'Unable to award birthday bonus.' });
    return;
  }
  await logCrmAudit(req.user!, 'award_birthday_bonus', 'profile', customerId, {
    points: result.points,
  });
  res.json(result);
});

crmRouter.post('/automations/sync', async (req: AuthenticatedRequest, res) => {
  await syncAllCrmProfiles();
  await logCrmAudit(req.user!, 'run_crm_sync', 'system', 'all');
  res.json({ ok: true });
});

crmRouter.get('/audit-logs', async (_req, res) => {
  const supabase = getSupabaseAdmin();
  const { data } = await supabase
    .from('crm_audit_logs')
    .select('*')
    .order('id', { ascending: false })
    .limit(100);
  res.json(data || []);
});
