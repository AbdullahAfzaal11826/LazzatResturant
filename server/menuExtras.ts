import crypto from 'crypto';
import { getSupabaseAdmin } from './supabase.ts';

export type SpiceLevel = 'none' | 'mild' | 'medium' | 'spicy' | 'extra_spicy';

export interface ProductCustomizationOption {
  id: string;
  name: string;
  price: number;
  group?: string;
}

export interface ProductExtras {
  ingredients: string;
  allergens: string;
  serving_info: string;
  spice_level: SpiceLevel;
  is_vegetarian: boolean;
  track_inventory: boolean;
  stock_quantity: number;
  low_stock_threshold: number;
  customizations: ProductCustomizationOption[];
}

export interface InventoryTransaction {
  id: string;
  product_id: number;
  product_name: string;
  change_qty: number;
  previous_stock: number;
  new_stock: number;
  reason: string;
  order_number: string;
  actor_email: string;
  created_at: string;
}

export const SPICE_LEVEL_OPTIONS = [
  { id: 'mild', label: 'Mild' },
  { id: 'medium', label: 'Medium (Lazat Signature)' },
  { id: 'spicy', label: 'Spicy' },
  { id: 'extra_spicy', label: 'Extra Spicy (Lahori)' },
] as const;

const DEFAULT_EXTRAS_ACTION = 'product_extras_registry';
const INVENTORY_LOG_ACTION = 'inventory_transaction';
const FAVORITES_ACTION = 'customer_favorites_list';

function isMissingTableError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  const msg = String(error.message || '').toLowerCase();
  return (
    error.code === 'PGRST205' ||
    error.code === '42P01' ||
    msg.includes('schema cache') ||
    msg.includes('does not exist')
  );
}

export function inferDefaultVegetarian(productName: string, categorySlug?: string): boolean {
  const slug = String(categorySlug || '').toLowerCase();
  const name = String(productName || '').toLowerCase();
  if (slug.includes('naan') || slug.includes('bread') || slug.includes('drink')) {
    return true;
  }
  if (
    /chicken|mutton|beef|lamb|goat|fish|prawn|keema|qeema|tikka|kabab|kebab|boti|champ|nihari|paya|haleem|hareesa|karahi/.test(
      name
    ) &&
    !/daal|dal|palak|paneer|aloo|gobi|raita|salad|chutney|naan|roti|lassi|tea|chai/.test(name)
  ) {
    return false;
  }
  if (
    /raita|salad|chutney|daal|dal|vegetable|veg|paneer|lassi|drink|water|soda|naan|roti|paratha|kulcha/.test(
      name
    )
  ) {
    return true;
  }
  return false;
}

export function inferDefaultSpiceLevel(productName: string, categorySlug?: string): SpiceLevel {
  const slug = String(categorySlug || '').toLowerCase();
  const name = String(productName || '').toLowerCase();
  if (
    slug.includes('drink') ||
    slug.includes('naan') ||
    slug.includes('bread') ||
    /raita|salad|lassi|water|soda|chai|kheer|sweet|gulab|mint/.test(name)
  ) {
    return 'none';
  }
  if (/spicy|mirch|green chili|peshawari|lahori|tawa|achari/.test(name)) {
    return 'spicy';
  }
  return 'medium';
}

export function defaultProductExtras(product?: {
  name?: string;
  category_slug?: string;
}): ProductExtras {
  return {
    ingredients: '',
    allergens: '',
    serving_info: '',
    spice_level: inferDefaultSpiceLevel(product?.name || '', product?.category_slug),
    is_vegetarian: inferDefaultVegetarian(product?.name || '', product?.category_slug),
    track_inventory: true,
    stock_quantity: 40,
    low_stock_threshold: 8,
    customizations: [],
  };
}

export function sanitizeCustomizationList(raw: unknown): ProductCustomizationOption[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const cleaned: ProductCustomizationOption[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const name = String(obj.name || '').trim().slice(0, 80);
    const price = Math.max(0, Math.round(Number(obj.price || 0)));
    if (!name || !Number.isFinite(price)) continue;
    const rawId = String(obj.id || '').trim();
    const id =
      rawId && /^[a-z0-9_-]{2,40}$/i.test(rawId)
        ? rawId
        : `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 24)}-${crypto
            .randomBytes(2)
            .toString('hex')}`;
    if (seen.has(id)) continue;
    seen.add(id);
    cleaned.push({
      id,
      name,
      price,
      group: String(obj.group || 'Extras').trim().slice(0, 40) || 'Extras',
    });
  }
  return cleaned;
}

export function sanitizeProductExtras(
  raw: unknown,
  fallback?: ProductExtras
): ProductExtras {
  const base = fallback || defaultProductExtras();
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Record<string, unknown>;
  const spice = ['none', 'mild', 'medium', 'spicy', 'extra_spicy'].includes(
    String(obj.spice_level || '')
  )
    ? (String(obj.spice_level) as SpiceLevel)
    : base.spice_level;

  return {
    ingredients:
      obj.ingredients !== undefined
        ? String(obj.ingredients || '').trim().slice(0, 600)
        : base.ingredients,
    allergens:
      obj.allergens !== undefined
        ? String(obj.allergens || '').trim().slice(0, 400)
        : base.allergens,
    serving_info:
      obj.serving_info !== undefined
        ? String(obj.serving_info || '').trim().slice(0, 160)
        : base.serving_info,
    spice_level: spice,
    is_vegetarian:
      obj.is_vegetarian !== undefined ? Boolean(obj.is_vegetarian) : base.is_vegetarian,
    track_inventory:
      obj.track_inventory !== undefined ? Boolean(obj.track_inventory) : base.track_inventory,
    stock_quantity:
      obj.stock_quantity !== undefined && Number.isFinite(Number(obj.stock_quantity))
        ? Math.max(0, Math.round(Number(obj.stock_quantity)))
        : base.stock_quantity,
    low_stock_threshold:
      obj.low_stock_threshold !== undefined &&
      Number.isFinite(Number(obj.low_stock_threshold))
        ? Math.max(0, Math.round(Number(obj.low_stock_threshold)))
        : base.low_stock_threshold,
    customizations:
      obj.customizations !== undefined
        ? sanitizeCustomizationList(obj.customizations)
        : base.customizations,
  };
}

export async function getAllProductExtrasMap(): Promise<Map<number, ProductExtras>> {
  const supabase = getSupabaseAdmin();
  const map = new Map<number, ProductExtras>();

  // Try native 007 table first
  const { data: nativeRows, error: nativeErr } = await supabase
    .from('product_extras')
    .select('*');

  if (!nativeErr && Array.isArray(nativeRows)) {
    for (const row of nativeRows) {
      map.set(
        Number(row.product_id),
        sanitizeProductExtras(row)
      );
    }
    return map;
  }

  // Fallback: read from crm_audit_logs registry entries
  if (nativeErr && !isMissingTableError(nativeErr)) {
    return map;
  }

  const { data: logRows } = await supabase
    .from('crm_audit_logs')
    .select('target_id, details_json')
    .eq('action', DEFAULT_EXTRAS_ACTION)
    .order('id', { ascending: false });

  for (const row of logRows || []) {
    const pid = Number(row.target_id);
    if (!Number.isFinite(pid) || map.has(pid)) continue;
    map.set(pid, sanitizeProductExtras(row.details_json));
  }
  return map;
}

export async function getSingleProductExtras(
  productId: number,
  productHint?: { name?: string; category_slug?: string }
): Promise<ProductExtras> {
  const all = await getAllProductExtrasMap();
  return all.get(productId) || defaultProductExtras(productHint);
}

export async function saveProductExtras(
  productId: number,
  nextExtras: ProductExtras,
  actorEmail = 'system@lazatrestaurant.pk'
): Promise<ProductExtras> {
  const supabase = getSupabaseAdmin();
  const clean = sanitizeProductExtras(nextExtras);

  const { error: nativeErr } = await supabase
    .from('product_extras')
    .upsert(
      {
        product_id: productId,
        ingredients: clean.ingredients,
        allergens: clean.allergens,
        serving_info: clean.serving_info,
        spice_level: clean.spice_level,
        is_vegetarian: clean.is_vegetarian,
        track_inventory: clean.track_inventory,
        stock_quantity: clean.stock_quantity,
        low_stock_threshold: clean.low_stock_threshold,
        customizations: clean.customizations,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'product_id' }
    );

  if (!nativeErr) {
    return clean;
  }

  // Fallback registry in crm_audit_logs (update latest or insert)
  const { data: existing } = await supabase
    .from('crm_audit_logs')
    .select('id')
    .eq('action', DEFAULT_EXTRAS_ACTION)
    .eq('target_id', String(productId))
    .order('id', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (existing?.id) {
    await supabase
      .from('crm_audit_logs')
      .update({
        admin_email: actorEmail,
        details_json: clean,
      })
      .eq('id', existing.id);
  } else {
    await supabase.from('crm_audit_logs').insert({
      admin_email: actorEmail,
      action: DEFAULT_EXTRAS_ACTION,
      target_type: 'product',
      target_id: String(productId),
      details_json: clean,
    });
  }

  return clean;
}

export async function recordInventoryTransaction(tx: Omit<InventoryTransaction, 'id' | 'created_at'>) {
  const supabase = getSupabaseAdmin();
  const { error: nativeErr } = await supabase.from('inventory_transactions').insert({
    product_id: tx.product_id,
    product_name: tx.product_name,
    change_qty: tx.change_qty,
    previous_stock: tx.previous_stock,
    new_stock: tx.new_stock,
    reason: tx.reason,
    order_number: tx.order_number,
    actor_email: tx.actor_email,
  });

  if (!nativeErr) return;

  await supabase.from('crm_audit_logs').insert({
    admin_email: tx.actor_email,
    action: INVENTORY_LOG_ACTION,
    target_type: 'product',
    target_id: String(tx.product_id),
    details_json: {
      product_id: tx.product_id,
      product_name: tx.product_name,
      change_qty: tx.change_qty,
      previous_stock: tx.previous_stock,
      new_stock: tx.new_stock,
      reason: tx.reason,
      order_number: tx.order_number,
    },
  });
}

export async function getInventoryTransactions(limit = 60): Promise<InventoryTransaction[]> {
  const supabase = getSupabaseAdmin();
  const { data: nativeRows, error: nativeErr } = await supabase
    .from('inventory_transactions')
    .select('*')
    .order('id', { ascending: false })
    .limit(limit);

  if (!nativeErr && Array.isArray(nativeRows)) {
    return nativeRows.map((r) => ({
      id: String(r.id),
      product_id: Number(r.product_id),
      product_name: String(r.product_name || ''),
      change_qty: Number(r.change_qty || 0),
      previous_stock: Number(r.previous_stock || 0),
      new_stock: Number(r.new_stock || 0),
      reason: String(r.reason || ''),
      order_number: String(r.order_number || ''),
      actor_email: String(r.actor_email || ''),
      created_at: String(r.created_at || new Date().toISOString()),
    }));
  }

  const { data: logs } = await supabase
    .from('crm_audit_logs')
    .select('id, admin_email, target_id, details_json, created_at')
    .eq('action', INVENTORY_LOG_ACTION)
    .order('id', { ascending: false })
    .limit(limit);

  return (logs || []).map((row) => {
    const d = (row.details_json || {}) as Record<string, unknown>;
    return {
      id: String(row.id),
      product_id: Number(d.product_id || row.target_id || 0),
      product_name: String(d.product_name || 'Dish'),
      change_qty: Number(d.change_qty || 0),
      previous_stock: Number(d.previous_stock || 0),
      new_stock: Number(d.new_stock || 0),
      reason: String(d.reason || 'Stock adjustment'),
      order_number: String(d.order_number || ''),
      actor_email: String(row.admin_email || ''),
      created_at: String(row.created_at || new Date().toISOString()),
    };
  });
}

export async function deductOrderInventory(
  items: { product_id: number | null; product_name: string; quantity: number }[],
  orderNumber: string
) {
  if (!items.length) return;
  const supabase = getSupabaseAdmin();
  const extrasMap = await getAllProductExtrasMap();

  for (const item of items) {
    if (!item.product_id || item.quantity <= 0) continue;
    const current = extrasMap.get(item.product_id) || defaultProductExtras({ name: item.product_name });
    if (!current.track_inventory) continue;

    const prevStock = current.stock_quantity;
    const nextStock = Math.max(0, prevStock - item.quantity);
    const updated = { ...current, stock_quantity: nextStock };
    await saveProductExtras(item.product_id, updated, 'order-engine@lazatrestaurant.pk');
    await recordInventoryTransaction({
      product_id: item.product_id,
      product_name: item.product_name,
      change_qty: -item.quantity,
      previous_stock: prevStock,
      new_stock: nextStock,
      reason: `Order placed (${orderNumber})`,
      order_number: orderNumber,
      actor_email: 'order-engine@lazatrestaurant.pk',
    });

    if (nextStock === 0) {
      await supabase
        .from('products')
        .update({ is_available: false })
        .eq('id', item.product_id);
    }
  }
}

export async function getCustomerFavoriteProductIds(customerId: string): Promise<number[]> {
  const supabase = getSupabaseAdmin();
  const { data: nativeRows, error: nativeErr } = await supabase
    .from('customer_favorites')
    .select('product_id')
    .eq('customer_id', customerId)
    .order('created_at', { ascending: false });

  if (!nativeErr && Array.isArray(nativeRows)) {
    return nativeRows.map((r) => Number(r.product_id)).filter((n) => Number.isFinite(n));
  }

  const { data: logRow } = await supabase
    .from('crm_audit_logs')
    .select('details_json')
    .eq('action', FAVORITES_ACTION)
    .eq('target_id', customerId)
    .order('id', { ascending: false })
    .limit(1)
    .maybeSingle();

  const ids = (logRow?.details_json as { product_ids?: unknown[] } | null)?.product_ids;
  return Array.isArray(ids)
    ? ids.map((x) => Number(x)).filter((n) => Number.isFinite(n))
    : [];
}

export async function toggleCustomerFavoriteProduct(
  customerId: string,
  productId: number,
  action: 'add' | 'remove' | 'toggle' = 'toggle'
): Promise<{ favoriteIds: number[]; isFavorite: boolean }> {
  const supabase = getSupabaseAdmin();
  const currentIds = await getCustomerFavoriteProductIds(customerId);
  const exists = currentIds.includes(productId);
  const shouldAdd = action === 'add' ? true : action === 'remove' ? false : !exists;

  // Attempt native 007 table first
  const { error: checkErr } = await supabase
    .from('customer_favorites')
    .select('id')
    .limit(1);

  if (!checkErr) {
    if (shouldAdd && !exists) {
      await supabase
        .from('customer_favorites')
        .upsert({ customer_id: customerId, product_id: productId }, { onConflict: 'customer_id,product_id' });
    } else if (!shouldAdd && exists) {
      await supabase
        .from('customer_favorites')
        .delete()
        .eq('customer_id', customerId)
        .eq('product_id', productId);
    }
    const updated = await getCustomerFavoriteProductIds(customerId);
    return { favoriteIds: updated, isFavorite: updated.includes(productId) };
  }

  // Fallback: store per-customer array inside crm_audit_logs
  const nextIds = shouldAdd
    ? Array.from(new Set([productId, ...currentIds]))
    : currentIds.filter((id) => id !== productId);

  const { data: existingLog } = await supabase
    .from('crm_audit_logs')
    .select('id')
    .eq('action', FAVORITES_ACTION)
    .eq('target_id', customerId)
    .order('id', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (existingLog?.id) {
    await supabase
      .from('crm_audit_logs')
      .update({ details_json: { product_ids: nextIds } })
      .eq('id', existingLog.id);
  } else {
    await supabase.from('crm_audit_logs').insert({
      admin_user_id: customerId,
      action: FAVORITES_ACTION,
      target_type: 'customer_favorites',
      target_id: customerId,
      details_json: { product_ids: nextIds },
    });
  }

  return { favoriteIds: nextIds, isFavorite: nextIds.includes(productId) };
}
