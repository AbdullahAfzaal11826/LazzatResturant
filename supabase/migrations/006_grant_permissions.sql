-- =============================================================================
-- LAZAT RESTAURANT — Migration 006: PostgreSQL Schema & Role Privilege Grants
-- =============================================================================
-- Purpose:
--   Ensure `service_role`, `authenticated`, and `anon` hold required PostgreSQL
--   SCHEMA / TABLE / SEQUENCE privileges so PostgREST (and Supabase JS SDK)
--   queries succeed while Row Level Security (RLS) policies in 002 & 005
--   continue to enforce row-level ownership and admin isolation.
-- =============================================================================

-- 1. Schema access
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

-- 2. Full backend service_role privileges across all public tables, sequences & routines
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT ALL ON ALL FUNCTIONS IN SCHEMA public TO service_role;

-- Sequence access for authenticated / anon inserts guarded by RLS
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated;

-- 3. Default privileges for future objects created by postgres
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  GRANT ALL ON TABLES TO service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  GRANT ALL ON SEQUENCES TO service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  GRANT ALL ON FUNCTIONS TO service_role;

-- 4. Public read-only catalog, settings & verified social proof (RLS applies)
GRANT SELECT ON TABLE
  public.categories,
  public.products,
  public.product_variants,
  public.restaurant_settings,
  public.gallery_images,
  public.reviews,
  public.blocked_slots,
  public.loyalty_settings,
  public.coupons
TO anon, authenticated;

-- 5. Public contact inquiry submission (RLS enforces non-empty validation)
GRANT INSERT ON TABLE public.contact_messages TO anon, authenticated;

-- 6. Authenticated customer & admin self-service / Realtime access (RLS enforces auth.uid() / is_admin())
GRANT SELECT, UPDATE ON TABLE
  public.profiles,
  public.customer_preferences,
  public.communication_preferences
TO authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.customer_addresses
TO authenticated;

GRANT SELECT, INSERT ON TABLE
  public.reviews,
  public.complaints
TO authenticated;

GRANT SELECT ON TABLE
  public.orders,
  public.order_items,
  public.payments,
  public.reservations,
  public.loyalty_accounts,
  public.loyalty_transactions,
  public.coupon_redemptions,
  public.contact_messages
TO authenticated;

-- 7. Keep helper functions callable by RLS and triggers; lock sensitive RPCs to service_role
GRANT EXECUTE ON FUNCTION public.is_admin() TO anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.recalculate_customer_crm(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.recalculate_customer_crm(UUID) TO service_role;

REVOKE ALL ON FUNCTION public.place_order_atomic(
  TEXT, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, INTEGER, JSONB
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.place_order_atomic(
  TEXT, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, INTEGER, JSONB
) TO service_role;

REVOKE ALL ON FUNCTION public.process_order_loyalty_completion(BIGINT, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.process_order_loyalty_completion(BIGINT, UUID) TO service_role;

REVOKE ALL ON FUNCTION public.reverse_order_loyalty(BIGINT, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reverse_order_loyalty(BIGINT, UUID) TO service_role;

-- 8. Refresh PostgREST schema cache immediately
NOTIFY pgrst, 'reload schema';
