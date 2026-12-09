-- =============================================================================
-- LAZAT RESTAURANT — Migration 007: Dish Metadata, Inventory & Favorites
-- =============================================================================
-- Note: Server code seamlessly supports both these native tables and
-- backwards-compatible fallback storage until this migration is run.
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.product_extras (
  product_id BIGINT PRIMARY KEY REFERENCES public.products(id) ON DELETE CASCADE,
  ingredients TEXT NOT NULL DEFAULT '',
  allergens TEXT NOT NULL DEFAULT '',
  serving_info TEXT NOT NULL DEFAULT '',
  spice_level TEXT NOT NULL DEFAULT 'medium'
    CHECK (spice_level IN ('none', 'mild', 'medium', 'spicy', 'extra_spicy')),
  is_vegetarian BOOLEAN NOT NULL DEFAULT FALSE,
  track_inventory BOOLEAN NOT NULL DEFAULT TRUE,
  stock_quantity INTEGER NOT NULL DEFAULT 40 CHECK (stock_quantity >= 0),
  low_stock_threshold INTEGER NOT NULL DEFAULT 8 CHECK (low_stock_threshold >= 0),
  customizations JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.inventory_transactions (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  product_id BIGINT NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  product_name TEXT NOT NULL DEFAULT '',
  change_qty INTEGER NOT NULL,
  previous_stock INTEGER NOT NULL DEFAULT 0,
  new_stock INTEGER NOT NULL DEFAULT 0,
  reason TEXT NOT NULL DEFAULT '',
  order_number TEXT NOT NULL DEFAULT '',
  actor_email TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_inventory_tx_product ON public.inventory_transactions(product_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.customer_favorites (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  customer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  product_id BIGINT NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(customer_id, product_id)
);

CREATE INDEX IF NOT EXISTS idx_customer_favorites_cust ON public.customer_favorites(customer_id);

ALTER TABLE public.product_extras ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_favorites ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read product extras" ON public.product_extras;
CREATE POLICY "Public read product extras" ON public.product_extras
  FOR SELECT USING (TRUE);

DROP POLICY IF EXISTS "Admin manage product extras" ON public.product_extras;
CREATE POLICY "Admin manage product extras" ON public.product_extras
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admin manage inventory transactions" ON public.inventory_transactions;
CREATE POLICY "Admin manage inventory transactions" ON public.inventory_transactions
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Customers manage own favorites" ON public.customer_favorites;
CREATE POLICY "Customers manage own favorites" ON public.customer_favorites
  FOR ALL USING (auth.uid() = customer_id OR public.is_admin())
  WITH CHECK (auth.uid() = customer_id OR public.is_admin());

GRANT ALL ON TABLE public.product_extras, public.inventory_transactions, public.customer_favorites TO service_role;
GRANT SELECT ON TABLE public.product_extras TO anon, authenticated;
GRANT SELECT, INSERT, DELETE ON TABLE public.customer_favorites TO authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated, service_role;

NOTIFY pgrst, 'reload schema';
