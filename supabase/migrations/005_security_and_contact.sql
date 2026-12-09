-- =============================================================================
-- LAZAT RESTAURANT — Migration 005: RPC Privilege Hardening & Contact Inquiries
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Restrict SECURITY DEFINER RPCs exclusively to service_role (Backend Only)
-- Prevents direct browser / anon calls from spoofing customer_id or farming points
-- -----------------------------------------------------------------------------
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

-- -----------------------------------------------------------------------------
-- 2. Contact Inquiries Table (Persists Contact Page Messages)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.contact_messages (
  id BIGSERIAL PRIMARY KEY,
  customer_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  subject TEXT NOT NULL DEFAULT 'Hospitality Inquiry',
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'in_progress', 'resolved')),
  admin_notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_contact_messages_status ON public.contact_messages(status, created_at DESC);

DROP TRIGGER IF EXISTS trg_contact_messages_updated_at ON public.contact_messages;
CREATE TRIGGER trg_contact_messages_updated_at
  BEFORE UPDATE ON public.contact_messages
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.contact_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public submit contact messages" ON public.contact_messages;
CREATE POLICY "Public submit contact messages" ON public.contact_messages
  FOR INSERT WITH CHECK (
    length(trim(name)) >= 2
    AND length(trim(email)) >= 5
    AND length(trim(message)) >= 5
    AND (customer_id IS NULL OR auth.uid() = customer_id)
  );

DROP POLICY IF EXISTS "Admin manage contact messages" ON public.contact_messages;
CREATE POLICY "Admin manage contact messages" ON public.contact_messages
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'contact_messages'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.contact_messages;
  END IF;
END;
$$;
