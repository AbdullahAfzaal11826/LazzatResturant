import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { apiFetch } from '../lib/api';
import { ensureBrowserSupabase, getSupabaseClient, onSupabaseClientReady } from '../lib/supabase';
import type {
  CartItem,
  Category,
  Product,
  ProductVariant,
  RestaurantSettings,
  SpiceLevel,
} from '../types';
import { useAuth } from './AuthContext';

const CART_STORAGE_KEY = 'lazat_cart_v1';

interface AppliedCoupon {
  code: string;
  discount_type: 'percentage' | 'fixed';
  discount_value: number;
  maximum_discount?: number | null;
  discount_amount: number;
}

interface AddToCartOptions {
  spiceLevel?: SpiceLevel;
  customizationIds?: string[];
}

interface StoreContextValue {
  settings: RestaurantSettings | null;
  categories: Category[];
  products: Product[];
  loadingStore: boolean;
  supabaseConfigured: boolean;
  schemaReady: boolean;
  storeError: string | null;
  refreshStore: () => Promise<void>;
  cart: CartItem[];
  cartOpen: boolean;
  setCartOpen: (open: boolean) => void;
  addToCart: (
    product: Product,
    variant: ProductVariant | null,
    quantity?: number,
    specialInstructions?: string,
    options?: AddToCartOptions
  ) => void;
  updateQuantity: (key: string, quantity: number) => void;
  updateVariant: (key: string, variant: ProductVariant) => void;
  removeFromCart: (key: string) => void;
  clearCart: () => void;
  appliedCoupon: AppliedCoupon | null;
  applyCouponCode: (code: string) => Promise<void>;
  removeCoupon: () => void;
  subtotal: number;
  cartCount: number;
  selectedOrderType: 'delivery' | 'pickup' | 'dine_in';
  setSelectedOrderType: (t: 'delivery' | 'pickup' | 'dine_in') => void;
  deliveryFee: number;
  discountAmount: number;
  totalAmount: number;
  favoriteIds: number[];
  isFavorite: (productId: number) => boolean;
  toggleFavorite: (productId: number) => Promise<boolean>;
  toastMessage: string | null;
  showToast: (msg: string) => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);

const SPICE_LABELS: Record<SpiceLevel, string> = {
  none: '',
  mild: 'Mild',
  medium: 'Medium (Lazat Signature)',
  spicy: 'Spicy',
  extra_spicy: 'Extra Spicy (Lahori)',
};

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [settings, setSettings] = useState<RestaurantSettings | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [favoriteIds, setFavoriteIds] = useState<number[]>([]);
  const [loadingStore, setLoadingStore] = useState(true);
  const [supabaseConfigured, setSupabaseConfigured] = useState(true);
  const [schemaReady, setSchemaReady] = useState(true);
  const [storeError, setStoreError] = useState<string | null>(null);

  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem(CART_STORAGE_KEY);
      return saved ? (JSON.parse(saved) as CartItem[]) : [];
    } catch {
      return [];
    }
  });
  const [cartOpen, setCartOpen] = useState(false);
  const [appliedCoupon, setAppliedCoupon] = useState<AppliedCoupon | null>(null);
  const [selectedOrderType, setSelectedOrderType] = useState<'delivery' | 'pickup' | 'dine_in'>('delivery');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  const refreshStore = useCallback(async () => {
    try {
      const health = await apiFetch<{
        ok: boolean;
        supabaseConfigured?: boolean;
        schemaReady?: boolean;
        schemaError?: string;
        supabaseUrl?: string;
        supabasePublishableKey?: string;
      }>('/api/health');
      if (health.supabaseUrl && health.supabasePublishableKey) {
        ensureBrowserSupabase(health.supabaseUrl, health.supabasePublishableKey);
      }
      if (health.supabaseConfigured === false) {
        setSupabaseConfigured(false);
        setSchemaReady(false);
        setStoreError('Supabase environment variables are not yet configured.');
        setLoadingStore(false);
        return;
      }
      setSupabaseConfigured(true);
      if (health.schemaReady === false) {
        setSchemaReady(false);
        setStoreError(
          health.schemaError
            ? `Supabase database requires migration setup (${health.schemaError}). Run migrations 001–006.`
            : 'Supabase SQL migrations (001–006) have not been executed yet.'
        );
        setLoadingStore(false);
        return;
      }
      setSchemaReady(true);
      setStoreError(null);

      const [s, c, p] = await Promise.all([
        apiFetch<RestaurantSettings>('/api/settings'),
        apiFetch<Category[]>('/api/categories'),
        apiFetch<Product[]>('/api/products'),
      ]);
      const safeCategories = Array.isArray(c) ? c : [];
      const safeProducts = Array.isArray(p) ? p : [];
      setSettings(s && typeof s === 'object' ? s : null);
      setCategories(safeCategories);
      setProducts(safeProducts);

      // Sync existing cart prices (base/variant + verified add-ons) & filter unavailable items
      setCart((prev) => {
        const prodMap = new Map(safeProducts.map((item) => [item.id, item]));
        return prev
          .filter((ci) => {
            const live = prodMap.get(ci.product_id);
            return live && live.is_available;
          })
          .map((ci) => {
            const live = prodMap.get(ci.product_id)!;
            const liveVar =
              live.variants.find((v) => v.id === ci.variant_id) || live.variants[0] || null;
            const effectiveBasePrice =
              live.discount_price !== null && live.discount_price < live.price
                ? live.discount_price
                : live.price;
            const allowedCustomMap = new Map((live.customizations || []).map((o) => [o.id, o]));
            const validCustomIds = (ci.customization_ids || []).filter((id) =>
              allowedCustomMap.has(id)
            );
            const addonsTotal = validCustomIds.reduce(
              (sum, id) => sum + (allowedCustomMap.get(id)?.price || 0),
              0
            );
            const addonLabels = validCustomIds.map((id) => {
              const opt = allowedCustomMap.get(id)!;
              return opt.price > 0 ? `${opt.name} (+Rs.${opt.price})` : opt.name;
            });

            return {
              ...ci,
              name: live.name,
              image_url: live.image_url,
              variants: live.variants,
              variant_id: liveVar ? liveVar.id : null,
              variant_label: liveVar ? liveVar.label : 'Standard',
              customization_ids: validCustomIds,
              customization_labels: addonLabels,
              unit_price: (liveVar ? liveVar.price : effectiveBasePrice) + addonsTotal,
            };
          });
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed loading store data.';
      const lower = msg.toLowerCase();
      setStoreError(msg);
      if (lower.includes('supabase')) {
        setSupabaseConfigured(false);
      }
      if (
        lower.includes('schema cache') ||
        lower.includes('does not exist') ||
        lower.includes('relation') ||
        lower.includes('permission denied')
      ) {
        setSchemaReady(false);
      }
    } finally {
      setLoadingStore(false);
    }
  }, []);

  useEffect(() => {
    refreshStore();
  }, [refreshStore]);

  // Sync favorite dishes for authenticated customers
  useEffect(() => {
    if (!user || !supabaseConfigured || !schemaReady) {
      setFavoriteIds([]);
      return;
    }
    apiFetch<{ favoriteIds: number[] }>('/api/auth/favorites')
      .then((res) => setFavoriteIds(Array.isArray(res.favoriteIds) ? res.favoriteIds : []))
      .catch(() => setFavoriteIds([]));
  }, [user, supabaseConfigured, schemaReady]);

  // Live menu updates via Supabase Realtime when browser keys and schema are ready
  useEffect(() => {
    if (!supabaseConfigured || !schemaReady) return;
    let activeChannel: ReturnType<NonNullable<ReturnType<typeof getSupabaseClient>>['channel']> | null = null;
    let activeClient = getSupabaseClient();

    const attach = (client: ReturnType<typeof getSupabaseClient>) => {
      if (!client) return;
      if (activeChannel && activeClient) {
        activeClient.removeChannel(activeChannel);
      }
      activeClient = client;
      activeChannel = client
        .channel('public-menu-sync')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'products' }, () => {
          refreshStore();
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'product_variants' }, () => {
          refreshStore();
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'categories' }, () => {
          refreshStore();
        })
        .subscribe();
    };

    if (activeClient) attach(activeClient);
    const unsubReady = onSupabaseClientReady((client) => attach(client));

    return () => {
      unsubReady();
      if (activeChannel && activeClient) {
        activeClient.removeChannel(activeChannel);
      }
    };
  }, [refreshStore, supabaseConfigured, schemaReady]);

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // ignore storage quota
    }
  }, [cart]);

  const addToCart = useCallback(
    (
      product: Product,
      variant: ProductVariant | null,
      quantity = 1,
      specialInstructions = '',
      options?: AddToCartOptions
    ) => {
      if (!product.is_available) {
        showToast(`${product.name} is currently unavailable.`);
        return;
      }
      if (product.track_inventory && typeof product.stock_quantity === 'number') {
        if (product.stock_quantity <= 0) {
          showToast(`${product.name} is currently out of stock.`);
          return;
        }
        if (quantity > product.stock_quantity) {
          showToast(`Only ${product.stock_quantity} serving(s) of ${product.name} remaining today.`);
          return;
        }
      }

      const chosen = variant || product.variants[0] || null;
      const variantId = chosen ? chosen.id : null;
      const variantLabel = chosen ? chosen.label : 'Standard';
      const fallbackPrice =
        product.discount_price !== null && product.discount_price < product.price
          ? product.discount_price
          : product.price;

      const allowedCustomMap = new Map((product.customizations || []).map((c) => [c.id, c]));
      const customIds = Array.from(
        new Set((options?.customizationIds || []).filter((id) => allowedCustomMap.has(id)))
      ).sort();
      const customLabels = customIds.map((id) => {
        const opt = allowedCustomMap.get(id)!;
        return opt.price > 0 ? `${opt.name} (+Rs.${opt.price})` : opt.name;
      });
      const addonsPrice = customIds.reduce(
        (sum, id) => sum + (allowedCustomMap.get(id)?.price || 0),
        0
      );

      const spiceLevel: SpiceLevel =
        product.spice_level === 'none'
          ? 'none'
          : options?.spiceLevel || product.spice_level || 'medium';

      const noteParts: string[] = [];
      if (spiceLevel !== 'none' && SPICE_LABELS[spiceLevel]) {
        noteParts.push(`Spice: ${SPICE_LABELS[spiceLevel]}`);
      }
      if (customLabels.length > 0) {
        noteParts.push(`Add-ons: ${customLabels.join(', ')}`);
      }
      const trimmedFreeNote = specialInstructions.trim();
      if (trimmedFreeNote) {
        noteParts.push(trimmedFreeNote);
      }

      const unitPrice = (chosen ? chosen.price : fallbackPrice) + addonsPrice;
      const cleanNotes = trimmedFreeNote;
      const key = `${product.id}-${variantId ?? 'base'}-${spiceLevel}-${customIds.join(',')}-${cleanNotes}`;

      setCart((prev) => {
        const idx = prev.findIndex((i) => i.key === key);
        if (idx >= 0) {
          const updated = [...prev];
          updated[idx] = { ...updated[idx], quantity: updated[idx].quantity + quantity };
          return updated;
        }
        return [
          ...prev,
          {
            key,
            product_id: product.id,
            name: product.name,
            image_url: product.image_url,
            variant_id: variantId,
            variant_label: variantLabel,
            unit_price: unitPrice,
            quantity,
            special_instructions: cleanNotes || noteParts.join(' · '),
            spice_level: spiceLevel,
            customization_ids: customIds,
            customization_labels: customLabels,
            variants: product.variants,
          },
        ];
      });
      showToast(`Added ${product.name} (${variantLabel}) to order`);
    },
    [showToast]
  );

  const updateQuantity = useCallback((key: string, quantity: number) => {
    setCart((prev) =>
      quantity <= 0
        ? prev.filter((i) => i.key !== key)
        : prev.map((i) => (i.key === key ? { ...i, quantity: Math.min(50, quantity) } : i))
    );
  }, []);

  const updateVariant = useCallback(
    (key: string, variant: ProductVariant) => {
      const prodMap = new Map(products.map((p) => [p.id, p]));
      setCart((prev) =>
        prev.map((item) => {
          if (item.key !== key) return item;
          const live = prodMap.get(item.product_id);
          const addonMap = new Map((live?.customizations || []).map((c) => [c.id, c.price]));
          const addonSum = (item.customization_ids || []).reduce(
            (sum, id) => sum + (addonMap.get(id) || 0),
            0
          );
          const newKey = `${item.product_id}-${variant.id}-${item.spice_level || 'medium'}-${(
            item.customization_ids || []
          ).join(',')}-${item.special_instructions}`;
          return {
            ...item,
            key: newKey,
            variant_id: variant.id,
            variant_label: variant.label,
            unit_price: variant.price + addonSum,
          };
        })
      );
    },
    [products]
  );

  const removeFromCart = useCallback((key: string) => {
    setCart((prev) => prev.filter((i) => i.key !== key));
  }, []);

  const clearCart = useCallback(() => {
    setCart([]);
    setAppliedCoupon(null);
  }, []);

  const isFavorite = useCallback(
    (productId: number) => favoriteIds.includes(productId),
    [favoriteIds]
  );

  const toggleFavorite = useCallback(
    async (productId: number): Promise<boolean> => {
      if (!user) {
        showToast('Please sign in to save your favorite dishes.');
        return false;
      }
      const currentlyFav = favoriteIds.includes(productId);
      setFavoriteIds((prev) =>
        currentlyFav ? prev.filter((id) => id !== productId) : [productId, ...prev]
      );
      try {
        const res = await apiFetch<{ favoriteIds: number[]; isFavorite: boolean }>(
          `/api/auth/favorites/${productId}`,
          {
            method: 'POST',
            body: JSON.stringify({ mode: 'toggle' }),
          }
        );
        setFavoriteIds(res.favoriteIds);
        showToast(res.isFavorite ? 'Saved to your favorite dishes' : 'Removed from favorites');
        return res.isFavorite;
      } catch (err) {
        setFavoriteIds((prev) =>
          currentlyFav ? [productId, ...prev] : prev.filter((id) => id !== productId)
        );
        showToast(err instanceof Error ? err.message : 'Unable to update favorites.');
        return currentlyFav;
      }
    },
    [user, favoriteIds, showToast]
  );

  const subtotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.unit_price * item.quantity, 0),
    [cart]
  );

  const cartCount = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart]
  );

  const applyCouponCode = useCallback(
    async (code: string) => {
      const res = await apiFetch<AppliedCoupon>('/api/coupons/validate', {
        method: 'POST',
        body: JSON.stringify({
          code,
          subtotal,
          items: cart.map((c) => ({ product_id: c.product_id })),
        }),
      });
      setAppliedCoupon(res);
      showToast(`Coupon ${res.code} applied`);
    },
    [subtotal, cart, showToast]
  );

  const removeCoupon = useCallback(() => {
    setAppliedCoupon(null);
  }, []);

  const discountAmount = useMemo(() => {
    if (!appliedCoupon || subtotal === 0) return 0;
    if (appliedCoupon.discount_type === 'percentage') {
      const computed = Math.round((subtotal * appliedCoupon.discount_value) / 100);
      if (
        appliedCoupon.maximum_discount !== null &&
        appliedCoupon.maximum_discount !== undefined
      ) {
        return Math.min(computed, appliedCoupon.maximum_discount);
      }
      return computed;
    }
    return Math.min(subtotal, appliedCoupon.discount_value);
  }, [appliedCoupon, subtotal]);

  const deliveryFee = useMemo(() => {
    if (!settings || cart.length === 0 || selectedOrderType !== 'delivery') return 0;
    return subtotal >= settings.free_delivery_threshold ? 0 : settings.delivery_fee;
  }, [settings, cart.length, selectedOrderType, subtotal]);

  const totalAmount = Math.max(0, subtotal - discountAmount + deliveryFee);

  return (
    <StoreContext.Provider
      value={{
        settings,
        categories,
        products,
        loadingStore,
        supabaseConfigured,
        schemaReady,
        storeError,
        refreshStore,
        cart,
        cartOpen,
        setCartOpen,
        addToCart,
        updateQuantity,
        updateVariant,
        removeFromCart,
        clearCart,
        appliedCoupon,
        applyCouponCode,
        removeCoupon,
        subtotal,
        cartCount,
        selectedOrderType,
        setSelectedOrderType,
        deliveryFee,
        discountAmount,
        totalAmount,
        favoriteIds,
        isFavorite,
        toggleFavorite,
        toastMessage,
        showToast,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
