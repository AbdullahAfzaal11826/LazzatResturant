import type { AuthUser } from './auth.ts';
import { getSupabaseAdmin } from './supabase.ts';

export type MembershipLevel = 'Bronze' | 'Silver' | 'Gold' | 'VIP';
export type SegmentKey = 'new' | 'regular' | 'loyal' | 'vip' | 'inactive' | 'high_spending';

export interface LoyaltySettingsRow {
  id: number;
  points_per_100_pkr: number;
  point_redemption_value_pkr: number;
  min_redeem_points: number;
  max_redeem_percent: number;
  birthday_bonus_points: number;
  returning_bonus_points: number;
  silver_min_spending: number;
  silver_min_orders: number;
  gold_min_spending: number;
  gold_min_orders: number;
  vip_min_spending: number;
  vip_min_orders: number;
  updated_at: string;
}

export interface SegmentationRulesRow {
  id: number;
  new_customer_days: number;
  regular_min_orders: number;
  loyal_min_orders: number;
  high_spending_min_pkr: number;
  inactive_days: number;
  updated_at: string;
}

export function normalizePhoneNumber(phone: string): string {
  const digits = String(phone || '').replace(/[^0-9]/g, '');
  if (!digits) return '';
  if (digits.startsWith('92') && digits.length >= 12) return `0${digits.slice(2)}`;
  return digits;
}

export function formatCustomerCode(uuid: string): string {
  return `LZT-${String(uuid || '').replace(/-/g, '').slice(0, 6).toUpperCase()}`;
}

export async function getLoyaltySettings(): Promise<LoyaltySettingsRow> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('loyalty_settings')
    .select('*')
    .eq('id', 1)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (data) return data as LoyaltySettingsRow;

  const { data: created, error: insErr } = await supabase
    .from('loyalty_settings')
    .upsert({ id: 1 }, { onConflict: 'id' })
    .select('*')
    .single();
  if (insErr) throw new Error(insErr.message);
  return created as LoyaltySettingsRow;
}

export async function getSegmentationRules(): Promise<SegmentationRulesRow> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('crm_segmentation_rules')
    .select('*')
    .eq('id', 1)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (data) return data as SegmentationRulesRow;

  const { data: created, error: insErr } = await supabase
    .from('crm_segmentation_rules')
    .upsert({ id: 1 }, { onConflict: 'id' })
    .select('*')
    .single();
  if (insErr) throw new Error(insErr.message);
  return created as SegmentationRulesRow;
}

export async function logCrmAudit(
  adminUser: Pick<AuthUser, 'id' | 'email'> | null,
  action: string,
  targetType: string,
  targetId: string | number,
  details: Record<string, unknown> = {}
): Promise<void> {
  const supabase = getSupabaseAdmin();
  await supabase.from('crm_audit_logs').insert({
    admin_user_id: adminUser?.id ?? null,
    admin_email: adminUser?.email ?? 'system',
    action,
    target_type: targetType,
    target_id: String(targetId),
    details_json: details,
  });
}

export async function linkGuestHistoryToUser(
  userId: string,
  email: string,
  phone: string
): Promise<void> {
  const supabase = getSupabaseAdmin();
  const cleanEmail = String(email || '').trim().toLowerCase();
  const phoneNorm = normalizePhoneNumber(phone);

  if (cleanEmail) {
    await supabase
      .from('orders')
      .update({ customer_id: userId })
      .is('customer_id', null)
      .ilike('customer_email', cleanEmail);

    await supabase
      .from('reservations')
      .update({ customer_id: userId })
      .is('customer_id', null)
      .ilike('email', cleanEmail);
  }

  if (phoneNorm) {
    const { data: unlinkedOrders } = await supabase
      .from('orders')
      .select('id, customer_phone')
      .is('customer_id', null);
    for (const o of unlinkedOrders || []) {
      if (normalizePhoneNumber(o.customer_phone) === phoneNorm) {
        await supabase.from('orders').update({ customer_id: userId }).eq('id', o.id);
      }
    }

    const { data: unlinkedRes } = await supabase
      .from('reservations')
      .select('id, phone')
      .is('customer_id', null);
    for (const r of unlinkedRes || []) {
      if (normalizePhoneNumber(r.phone) === phoneNorm) {
        await supabase.from('reservations').update({ customer_id: userId }).eq('id', r.id);
      }
    }
  }
}

export async function ensureCustomerRecords(
  userId: string,
  opts?: { dateOfBirth?: string; marketingConsent?: boolean }
): Promise<void> {
  const supabase = getSupabaseAdmin();

  const { data: profile } = await supabase
    .from('profiles')
    .select('id, email, phone, date_of_birth')
    .eq('id', userId)
    .maybeSingle();

  if (!profile) return;

  await supabase
    .from('loyalty_accounts')
    .upsert({ customer_id: userId }, { onConflict: 'customer_id', ignoreDuplicates: true });

  await supabase
    .from('customer_preferences')
    .upsert({ customer_id: userId }, { onConflict: 'customer_id', ignoreDuplicates: true });

  await supabase
    .from('communication_preferences')
    .upsert({ customer_id: userId }, { onConflict: 'customer_id', ignoreDuplicates: true });

  if (opts?.dateOfBirth && /^\d{4}-\d{2}-\d{2}$/.test(opts.dateOfBirth)) {
    await supabase
      .from('profiles')
      .update({ date_of_birth: opts.dateOfBirth })
      .eq('id', userId);
  }

  if (opts?.marketingConsent !== undefined) {
    await supabase
      .from('customer_preferences')
      .update({
        marketing_consent: opts.marketingConsent,
        communication_preference: opts.marketingConsent ? 'both' : 'none',
      })
      .eq('customer_id', userId);

    await supabase
      .from('communication_preferences')
      .update({
        promotional_messages: opts.marketingConsent,
        unsubscribed_at: opts.marketingConsent ? null : new Date().toISOString(),
      })
      .eq('customer_id', userId);
  }

  await linkGuestHistoryToUser(userId, profile.email, profile.phone);
  await recalculateCustomerCRM(userId);
}

export async function recalculateCustomerCRM(customerId: string): Promise<void> {
  if (!customerId) return;
  const supabase = getSupabaseAdmin();
  const { error } = await supabase.rpc('recalculate_customer_crm', {
    p_customer_id: customerId,
  });
  if (error) {
    console.warn('[CRM] recalculate_customer_crm failed:', error.message);
  }
}

export async function syncAllCrmProfiles(): Promise<void> {
  const supabase = getSupabaseAdmin();
  const { data: profiles } = await supabase
    .from('profiles')
    .select('id')
    .eq('role', 'customer');

  for (const p of profiles || []) {
    await recalculateCustomerCRM(p.id);
  }
}

export async function processOrderLoyaltyCompletion(
  orderId: number,
  adminUserId?: string
): Promise<{ awardedPoints: number }> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase.rpc('process_order_loyalty_completion', {
    p_order_id: orderId,
    p_actor_id: adminUserId ?? null,
  });
  if (error) {
    console.warn('[CRM] process_order_loyalty_completion failed:', error.message);
    return { awardedPoints: 0 };
  }
  return { awardedPoints: Number(data || 0) };
}

export async function reverseOrderLoyalty(orderId: number, adminUserId?: string): Promise<void> {
  const supabase = getSupabaseAdmin();
  const { error } = await supabase.rpc('reverse_order_loyalty', {
    p_order_id: orderId,
    p_actor_id: adminUserId ?? null,
  });
  if (error) {
    console.warn('[CRM] reverse_order_loyalty failed:', error.message);
  }
}

export async function awardBirthdayBonus(
  customerId: string,
  adminUserId?: string
): Promise<{ awarded: boolean; points: number; reason?: string }> {
  const supabase = getSupabaseAdmin();
  const { data: profile } = await supabase
    .from('profiles')
    .select('id, full_name, date_of_birth')
    .eq('id', customerId)
    .maybeSingle();

  if (!profile) return { awarded: false, points: 0, reason: 'Customer profile not found.' };
  if (!profile.date_of_birth) {
    return { awarded: false, points: 0, reason: 'Customer birthday is not set.' };
  }

  const cfg = await getLoyaltySettings();
  const year = new Date().getFullYear();
  const bdayKey = `birthday-${customerId}-${year}`;

  const { data: existingTx } = await supabase
    .from('loyalty_transactions')
    .select('id')
    .eq('idempotency_key', bdayKey)
    .maybeSingle();

  if (existingTx) {
    return { awarded: false, points: 0, reason: `Birthday bonus already awarded for ${year}.` };
  }

  const { error: txErr } = await supabase.from('loyalty_transactions').insert({
    customer_id: customerId,
    order_id: null,
    points: cfg.birthday_bonus_points,
    transaction_type: 'bonus_birthday',
    description: `Birthday celebration bonus (${year}) for ${profile.full_name}`,
    idempotency_key: bdayKey,
    created_by: adminUserId ?? null,
  });
  if (txErr) {
    return { awarded: false, points: 0, reason: txErr.message };
  }

  const { data: account } = await supabase
    .from('loyalty_accounts')
    .select('total_points, available_points')
    .eq('customer_id', customerId)
    .maybeSingle();

  const nextTotal = Number(account?.total_points || 0) + cfg.birthday_bonus_points;
  const nextAvail = Number(account?.available_points || 0) + cfg.birthday_bonus_points;

  await supabase.from('loyalty_accounts').upsert(
    {
      customer_id: customerId,
      total_points: nextTotal,
      available_points: nextAvail,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'customer_id' }
  );

  return { awarded: true, points: cfg.birthday_bonus_points };
}

export async function validateCouponForCustomer(params: {
  code: string;
  subtotal: number;
  customerId?: string | null;
  items?: { product_id: number; category_id?: number }[];
}): Promise<{
  valid: boolean;
  error?: string;
  coupon?: {
    id: number;
    code: string;
    title: string;
    discount_type: 'percentage' | 'fixed';
    discount_value: number;
    maximum_discount: number | null;
    discount_amount: number;
  };
}> {
  const supabase = getSupabaseAdmin();
  const cleanCode = String(params.code || '').trim().toUpperCase();
  if (!cleanCode) return { valid: false, error: 'Please enter a coupon code.' };

  const { data: coupon } = await supabase
    .from('coupons')
    .select('*')
    .eq('code', cleanCode)
    .maybeSingle();

  if (!coupon || !coupon.is_active) {
    return { valid: false, error: 'Invalid or inactive coupon code.' };
  }
  if (coupon.start_date && new Date(coupon.start_date) > new Date()) {
    return { valid: false, error: 'This coupon is not active yet.' };
  }
  if (coupon.expiry_date && new Date(coupon.expiry_date) < new Date()) {
    return { valid: false, error: 'This coupon has expired.' };
  }
  if (coupon.usage_limit !== null && coupon.used_count >= coupon.usage_limit) {
    return { valid: false, error: 'This coupon has reached its maximum usage limit.' };
  }
  if (params.subtotal < coupon.minimum_order_amount) {
    return {
      valid: false,
      error: `Minimum order of PKR ${Number(coupon.minimum_order_amount).toLocaleString()} required for ${coupon.code}.`,
    };
  }

  if (params.customerId && coupon.per_customer_limit > 0) {
    const { count } = await supabase
      .from('coupon_redemptions')
      .select('id', { count: 'exact', head: true })
      .eq('coupon_id', coupon.id)
      .eq('customer_id', params.customerId);
    if ((count || 0) >= coupon.per_customer_limit) {
      return { valid: false, error: `You have already used coupon ${coupon.code}.` };
    }
  }

  let customerInfo: {
    id: string;
    total_orders: number;
    membership_level: MembershipLevel;
    date_of_birth: string | null;
  } | null = null;

  if (params.customerId) {
    const [{ data: prof }, { data: pref }, { data: loy }] = await Promise.all([
      supabase.from('profiles').select('id, date_of_birth').eq('id', params.customerId).maybeSingle(),
      supabase
        .from('customer_preferences')
        .select('total_orders')
        .eq('customer_id', params.customerId)
        .maybeSingle(),
      supabase
        .from('loyalty_accounts')
        .select('membership_level')
        .eq('customer_id', params.customerId)
        .maybeSingle(),
    ]);
    if (prof) {
      customerInfo = {
        id: prof.id,
        total_orders: Number(pref?.total_orders || 0),
        membership_level: (loy?.membership_level || 'Bronze') as MembershipLevel,
        date_of_birth: prof.date_of_birth || null,
      };
    }
  }

  switch (coupon.eligibility_type) {
    case 'new_customer':
      if (customerInfo && customerInfo.total_orders > 0) {
        return { valid: false, error: `${coupon.code} is valid for first-time orders only.` };
      }
      break;
    case 'returning':
      if (!customerInfo || customerInfo.total_orders < 1) {
        return { valid: false, error: `${coupon.code} is exclusive to returning guests.` };
      }
      break;
    case 'vip':
      if (!customerInfo || customerInfo.membership_level !== 'VIP') {
        return { valid: false, error: `${coupon.code} is exclusive to VIP loyalty members.` };
      }
      break;
    case 'gold_plus':
      if (!customerInfo || !['Gold', 'VIP'].includes(customerInfo.membership_level)) {
        return { valid: false, error: `${coupon.code} requires Gold or VIP membership.` };
      }
      break;
    case 'birthday': {
      if (!customerInfo || !customerInfo.date_of_birth) {
        return {
          valid: false,
          error: `${coupon.code} is a birthday reward. Add your birth date in your profile.`,
        };
      }
      const todayMonth = new Date().toISOString().slice(5, 7);
      const dobMonth = customerInfo.date_of_birth.slice(5, 7);
      if (dobMonth !== todayMonth) {
        return { valid: false, error: `${coupon.code} is valid during your birth month.` };
      }
      break;
    }
    case 'specific_customer':
      if (!customerInfo || customerInfo.id !== coupon.target_customer_id) {
        return { valid: false, error: `You are not eligible for personalized coupon ${coupon.code}.` };
      }
      break;
    case 'category_dish': {
      const items = params.items || [];
      if (items.length > 0) {
        const prodIds = items.map((i) => i.product_id).filter(Boolean);
        const { data: prodRows } = await supabase
          .from('products')
          .select('id, category_id')
          .in('id', prodIds);
        const matches = (prodRows || []).some(
          (pr) =>
            (coupon.target_product_id && pr.id === coupon.target_product_id) ||
            (coupon.target_category_id && pr.category_id === coupon.target_category_id)
        );
        if (!matches) {
          return {
            valid: false,
            error: `Add an eligible dish to your order to activate ${coupon.code}.`,
          };
        }
      }
      break;
    }
  }

  let discountAmount =
    coupon.discount_type === 'percentage'
      ? Math.round((params.subtotal * coupon.discount_value) / 100)
      : Math.min(params.subtotal, coupon.discount_value);

  if (coupon.discount_type === 'percentage' && coupon.maximum_discount !== null && discountAmount > coupon.maximum_discount) {
    discountAmount = coupon.maximum_discount;
  }

  return {
    valid: true,
    coupon: {
      id: coupon.id,
      code: coupon.code,
      title: coupon.title || coupon.code,
      discount_type: coupon.discount_type,
      discount_value: coupon.discount_value,
      maximum_discount: coupon.maximum_discount ?? null,
      discount_amount: discountAmount,
    },
  };
}
