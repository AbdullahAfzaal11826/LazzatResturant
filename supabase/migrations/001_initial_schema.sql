-- =============================================================================
-- LAZAT RESTAURANT — Migration 001: Complete Relational PostgreSQL Schema
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- -----------------------------------------------------------------------------
-- A. User Profiles (linked 1:1 with Supabase auth.users)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  phone_normalized TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT 'customer' CHECK (role IN ('customer', 'admin', 'super_admin')),
  avatar_url TEXT NOT NULL DEFAULT '',
  date_of_birth DATE,
  crm_notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Defensive column additions in case public.profiles already existed prior to migration 001
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS full_name TEXT NOT NULL DEFAULT '';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS email TEXT NOT NULL DEFAULT '';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS phone TEXT NOT NULL DEFAULT '';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS phone_normalized TEXT NOT NULL DEFAULT '';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'customer';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS avatar_url TEXT NOT NULL DEFAULT '';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS date_of_birth DATE;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS crm_notes TEXT NOT NULL DEFAULT '';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE INDEX IF NOT EXISTS idx_profiles_email ON public.profiles(LOWER(email));
CREATE INDEX IF NOT EXISTS idx_profiles_phone_norm ON public.profiles(phone_normalized);
CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles(role);

-- -----------------------------------------------------------------------------
-- B. Product Categories
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.categories (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  image_url TEXT NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  display_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_categories_active_order ON public.categories(is_active, display_order);

-- -----------------------------------------------------------------------------
-- C. Products & Product Variants
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.products (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  category_id BIGINT NOT NULL REFERENCES public.categories(id) ON DELETE RESTRICT,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  price INTEGER NOT NULL CHECK (price >= 0),
  discount_price INTEGER CHECK (discount_price IS NULL OR discount_price >= 0),
  image_url TEXT NOT NULL DEFAULT '',
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  is_featured BOOLEAN NOT NULL DEFAULT FALSE,
  is_popular BOOLEAN NOT NULL DEFAULT FALSE,
  popularity_score INTEGER NOT NULL DEFAULT 0,
  portion_type TEXT NOT NULL DEFAULT 'single' CHECK (portion_type IN ('karahi', 'qty', 'single')),
  preparation_time INTEGER NOT NULL DEFAULT 25,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_products_category ON public.products(category_id);
CREATE INDEX IF NOT EXISTS idx_products_available ON public.products(is_available);
CREATE INDEX IF NOT EXISTS idx_products_featured ON public.products(is_featured);

CREATE TABLE IF NOT EXISTS public.product_variants (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  product_id BIGINT NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  price INTEGER NOT NULL CHECK (price >= 0),
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_product_variants_product ON public.product_variants(product_id, sort_order);

-- -----------------------------------------------------------------------------
-- D. Customer Addresses
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.customer_addresses (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  customer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  address_title TEXT NOT NULL DEFAULT 'Home',
  complete_address TEXT NOT NULL,
  city TEXT NOT NULL DEFAULT 'Lahore',
  delivery_instructions TEXT NOT NULL DEFAULT '',
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_customer_addresses_customer ON public.customer_addresses(customer_id);

-- -----------------------------------------------------------------------------
-- E. Orders & F. Order Items (with immutable product/price snapshots)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.orders (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_number TEXT NOT NULL UNIQUE,
  idempotency_key TEXT UNIQUE,
  customer_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  subtotal INTEGER NOT NULL CHECK (subtotal >= 0),
  discount_amount INTEGER NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  loyalty_points_redeemed INTEGER NOT NULL DEFAULT 0 CHECK (loyalty_points_redeemed >= 0),
  loyalty_discount_amount INTEGER NOT NULL DEFAULT 0 CHECK (loyalty_discount_amount >= 0),
  loyalty_points_earned INTEGER NOT NULL DEFAULT 0 CHECK (loyalty_points_earned >= 0),
  delivery_fee INTEGER NOT NULL DEFAULT 0 CHECK (delivery_fee >= 0),
  total_amount INTEGER NOT NULL CHECK (total_amount >= 0),
  order_type TEXT NOT NULL CHECK (order_type IN ('delivery', 'pickup', 'dine_in')),
  payment_method TEXT NOT NULL CHECK (payment_method IN ('cod', 'cash_pickup', 'jazzcash', 'easypaisa', 'bank_transfer', 'card')),
  payment_status TEXT NOT NULL DEFAULT 'Pending' CHECK (payment_status IN ('Pending', 'Awaiting Verification', 'Paid', 'Failed', 'Refunded')),
  order_status TEXT NOT NULL DEFAULT 'Pending' CHECK (order_status IN ('Pending', 'Confirmed', 'Preparing', 'Ready', 'Out for Delivery', 'Delivered', 'Cancelled')),
  coupon_code TEXT NOT NULL DEFAULT '',
  delivery_address TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL DEFAULT 'Lahore',
  customer_name TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  customer_email TEXT NOT NULL DEFAULT '',
  special_instructions TEXT NOT NULL DEFAULT '',
  estimated_minutes INTEGER NOT NULL DEFAULT 35,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_orders_customer ON public.orders(customer_id);
CREATE INDEX IF NOT EXISTS idx_orders_number ON public.orders(order_number);
CREATE INDEX IF NOT EXISTS idx_orders_status ON public.orders(order_status);
CREATE INDEX IF NOT EXISTS idx_orders_created ON public.orders(created_at DESC);

CREATE TABLE IF NOT EXISTS public.order_items (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id BIGINT NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  product_id BIGINT REFERENCES public.products(id) ON DELETE SET NULL,
  product_name TEXT NOT NULL,
  selected_variant TEXT NOT NULL DEFAULT 'Standard',
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_price INTEGER NOT NULL CHECK (unit_price >= 0),
  total_price INTEGER NOT NULL CHECK (total_price >= 0),
  special_instructions TEXT NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_order_items_order ON public.order_items(order_id);

-- -----------------------------------------------------------------------------
-- G. Payments (No raw card numbers/CVV stored)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.payments (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id BIGINT NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  customer_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  payment_method TEXT NOT NULL CHECK (payment_method IN ('cod', 'cash_pickup', 'jazzcash', 'easypaisa', 'bank_transfer', 'card')),
  transaction_reference TEXT UNIQUE,
  idempotency_key TEXT UNIQUE,
  amount INTEGER NOT NULL CHECK (amount >= 0),
  payment_status TEXT NOT NULL DEFAULT 'Pending' CHECK (payment_status IN ('Pending', 'Awaiting Verification', 'Paid', 'Failed', 'Refunded')),
  mode TEXT NOT NULL DEFAULT 'sandbox' CHECK (mode IN ('live', 'sandbox')),
  gateway_response_reference TEXT NOT NULL DEFAULT '',
  metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_payments_order ON public.payments(order_id);
CREATE INDEX IF NOT EXISTS idx_payments_customer ON public.payments(customer_id);

-- -----------------------------------------------------------------------------
-- H. Reservations & Blocked Slots
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.reservations (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  reference_code TEXT NOT NULL UNIQUE,
  customer_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  customer_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  reservation_date DATE NOT NULL,
  reservation_time TEXT NOT NULL,
  guests INTEGER NOT NULL CHECK (guests >= 1 AND guests <= 40),
  special_request TEXT NOT NULL DEFAULT '',
  reservation_status TEXT NOT NULL DEFAULT 'Pending' CHECK (reservation_status IN ('Pending', 'Confirmed', 'Rejected', 'Completed', 'Cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reservations_slot ON public.reservations(reservation_date, reservation_time);
CREATE INDEX IF NOT EXISTS idx_reservations_customer ON public.reservations(customer_id);

CREATE TABLE IF NOT EXISTS public.blocked_slots (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  slot_date DATE NOT NULL,
  slot_time TEXT NOT NULL,
  reason TEXT NOT NULL DEFAULT 'Private Event / Fully Booked',
  UNIQUE(slot_date, slot_time)
);

-- -----------------------------------------------------------------------------
-- I. Reviews and Feedback
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.reviews (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  customer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  order_id BIGINT REFERENCES public.orders(id) ON DELETE SET NULL,
  customer_name TEXT NOT NULL,
  feedback_type TEXT NOT NULL DEFAULT 'review' CHECK (feedback_type IN ('review', 'complaint', 'suggestion')),
  rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
  food_rating INTEGER NOT NULL DEFAULT 5 CHECK (food_rating >= 1 AND food_rating <= 5),
  delivery_rating INTEGER CHECK (delivery_rating IS NULL OR (delivery_rating >= 1 AND delivery_rating <= 5)),
  experience_rating INTEGER NOT NULL DEFAULT 5 CHECK (experience_rating >= 1 AND experience_rating <= 5),
  review_text TEXT NOT NULL,
  is_approved BOOLEAN NOT NULL DEFAULT FALSE,
  admin_response TEXT NOT NULL DEFAULT '',
  responded_at TIMESTAMPTZ,
  responded_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_reviews_order_verified
  ON public.reviews(order_id)
  WHERE order_id IS NOT NULL AND feedback_type = 'review';

CREATE INDEX IF NOT EXISTS idx_reviews_approved ON public.reviews(is_approved, feedback_type);

-- -----------------------------------------------------------------------------
-- J. Coupons & Redemptions
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.coupons (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL DEFAULT '',
  discount_type TEXT NOT NULL CHECK (discount_type IN ('percentage', 'fixed')),
  discount_value INTEGER NOT NULL CHECK (discount_value > 0),
  minimum_order_amount INTEGER NOT NULL DEFAULT 0 CHECK (minimum_order_amount >= 0),
  maximum_discount INTEGER CHECK (maximum_discount IS NULL OR maximum_discount >= 0),
  usage_limit INTEGER CHECK (usage_limit IS NULL OR usage_limit > 0),
  used_count INTEGER NOT NULL DEFAULT 0 CHECK (used_count >= 0),
  per_customer_limit INTEGER NOT NULL DEFAULT 1 CHECK (per_customer_limit >= 0),
  eligibility_type TEXT NOT NULL DEFAULT 'all' CHECK (eligibility_type IN ('all', 'new_customer', 'returning', 'vip', 'gold_plus', 'birthday', 'specific_customer', 'category_dish')),
  target_customer_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  target_product_id BIGINT REFERENCES public.products(id) ON DELETE SET NULL,
  target_category_id BIGINT REFERENCES public.categories(id) ON DELETE SET NULL,
  start_date TIMESTAMPTZ,
  expiry_date TIMESTAMPTZ,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.coupon_redemptions (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  coupon_id BIGINT NOT NULL REFERENCES public.coupons(id) ON DELETE CASCADE,
  customer_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  order_id BIGINT NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  redeemed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(coupon_id, order_id)
);

CREATE INDEX IF NOT EXISTS idx_coupon_redemptions_cust ON public.coupon_redemptions(coupon_id, customer_id);

-- -----------------------------------------------------------------------------
-- K. Loyalty Accounts, Transactions & Configurable Rules
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.loyalty_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  points_per_100_pkr INTEGER NOT NULL DEFAULT 1,
  point_redemption_value_pkr INTEGER NOT NULL DEFAULT 10,
  min_redeem_points INTEGER NOT NULL DEFAULT 10,
  max_redeem_percent INTEGER NOT NULL DEFAULT 50,
  birthday_bonus_points INTEGER NOT NULL DEFAULT 50,
  returning_bonus_points INTEGER NOT NULL DEFAULT 15,
  silver_min_spending INTEGER NOT NULL DEFAULT 10000,
  silver_min_orders INTEGER NOT NULL DEFAULT 3,
  gold_min_spending INTEGER NOT NULL DEFAULT 25000,
  gold_min_orders INTEGER NOT NULL DEFAULT 7,
  vip_min_spending INTEGER NOT NULL DEFAULT 50000,
  vip_min_orders INTEGER NOT NULL DEFAULT 12,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.loyalty_accounts (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  customer_id UUID NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
  total_points INTEGER NOT NULL DEFAULT 0 CHECK (total_points >= 0),
  available_points INTEGER NOT NULL DEFAULT 0 CHECK (available_points >= 0),
  membership_level TEXT NOT NULL DEFAULT 'Bronze' CHECK (membership_level IN ('Bronze', 'Silver', 'Gold', 'VIP')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.loyalty_transactions (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  customer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  order_id BIGINT REFERENCES public.orders(id) ON DELETE SET NULL,
  points INTEGER NOT NULL,
  transaction_type TEXT NOT NULL CHECK (transaction_type IN ('earn_order', 'redeem_order', 'bonus_birthday', 'bonus_returning', 'reversal_cancelled', 'admin_adjustment')),
  description TEXT NOT NULL,
  idempotency_key TEXT NOT NULL UNIQUE,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_loyalty_tx_customer ON public.loyalty_transactions(customer_id);
CREATE INDEX IF NOT EXISTS idx_loyalty_tx_order ON public.loyalty_transactions(order_id);

-- -----------------------------------------------------------------------------
-- L. CRM Customer Preferences & Segmentation Rules
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.crm_segmentation_rules (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  new_customer_days INTEGER NOT NULL DEFAULT 30,
  regular_min_orders INTEGER NOT NULL DEFAULT 2,
  loyal_min_orders INTEGER NOT NULL DEFAULT 5,
  high_spending_min_pkr INTEGER NOT NULL DEFAULT 25000,
  inactive_days INTEGER NOT NULL DEFAULT 45,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.customer_preferences (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  customer_id UUID NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
  favorite_category TEXT NOT NULL DEFAULT '',
  favorite_products JSONB NOT NULL DEFAULT '[]'::jsonb,
  marketing_consent BOOLEAN NOT NULL DEFAULT FALSE,
  communication_preference TEXT NOT NULL DEFAULT 'email' CHECK (communication_preference IN ('email', 'whatsapp', 'both', 'none')),
  total_orders INTEGER NOT NULL DEFAULT 0,
  total_spending INTEGER NOT NULL DEFAULT 0,
  last_order_at TIMESTAMPTZ,
  preferred_payment_method TEXT NOT NULL DEFAULT '',
  segments JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- M. Gallery Images
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.gallery_images (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Karahi',
  image_url TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  display_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- N. Complaints
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.complaints (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  customer_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  order_id BIGINT REFERENCES public.orders(id) ON DELETE SET NULL,
  customer_name TEXT NOT NULL DEFAULT '',
  customer_email TEXT NOT NULL DEFAULT '',
  customer_phone TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'Food Quality',
  subject TEXT NOT NULL,
  description TEXT NOT NULL,
  severity TEXT NOT NULL DEFAULT 'medium' CHECK (severity IN ('low', 'medium', 'high')),
  complaint_status TEXT NOT NULL DEFAULT 'open' CHECK (complaint_status IN ('open', 'in_review', 'resolved')),
  admin_response TEXT NOT NULL DEFAULT '',
  admin_notified_read BOOLEAN NOT NULL DEFAULT FALSE,
  responded_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_complaints_customer ON public.complaints(customer_id);
CREATE INDEX IF NOT EXISTS idx_complaints_status ON public.complaints(complaint_status);

-- -----------------------------------------------------------------------------
-- O. Communication Preferences, Campaigns, Logs, Audit & Restaurant Settings
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.communication_preferences (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  customer_id UUID NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
  email_notifications BOOLEAN NOT NULL DEFAULT TRUE,
  whatsapp_notifications BOOLEAN NOT NULL DEFAULT TRUE,
  promotional_messages BOOLEAN NOT NULL DEFAULT FALSE,
  unsubscribe_token TEXT NOT NULL UNIQUE DEFAULT encode(gen_random_bytes(18), 'hex'),
  unsubscribed_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.marketing_campaigns (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  title TEXT NOT NULL,
  message_type TEXT NOT NULL CHECK (message_type IN ('email_promotion', 'whatsapp_promotion', 'special_offer', 'birthday', 'reengagement', 'order_notification', 'reservation_confirmation')),
  channel TEXT NOT NULL CHECK (channel IN ('email', 'whatsapp')),
  segment_filter TEXT NOT NULL DEFAULT 'all',
  subject TEXT NOT NULL DEFAULT '',
  message_body TEXT NOT NULL,
  coupon_code TEXT NOT NULL DEFAULT '',
  total_targeted INTEGER NOT NULL DEFAULT 0,
  sent_count INTEGER NOT NULL DEFAULT 0,
  skipped_no_consent INTEGER NOT NULL DEFAULT 0,
  failed_count INTEGER NOT NULL DEFAULT 0,
  not_configured_count INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'completed',
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.communication_logs (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  campaign_id BIGINT REFERENCES public.marketing_campaigns(id) ON DELETE SET NULL,
  customer_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  channel TEXT NOT NULL CHECK (channel IN ('email', 'whatsapp')),
  message_type TEXT NOT NULL,
  recipient TEXT NOT NULL,
  subject TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('sent', 'skipped_no_consent', 'provider_not_configured', 'failed')),
  error_detail TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.crm_audit_logs (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  admin_user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  admin_email TEXT NOT NULL DEFAULT '',
  action TEXT NOT NULL,
  target_type TEXT NOT NULL DEFAULT '',
  target_id TEXT NOT NULL DEFAULT '',
  details_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.restaurant_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  name TEXT NOT NULL DEFAULT 'LAZAT RESTAURANT',
  tagline TEXT NOT NULL DEFAULT 'LAZAT — HAR NIWAL MEIN ASLI PUNJABI ZAIKA.',
  logo_url TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT 'Plot 48, Block C-3, Main Boulevard Gulberg III, Lahore, Pakistan',
  phone TEXT NOT NULL DEFAULT '+92 42 3578 4920',
  whatsapp TEXT NOT NULL DEFAULT '+92 300 8451920',
  email TEXT NOT NULL DEFAULT 'hospitality@lazatrestaurant.pk',
  opening_hours TEXT NOT NULL DEFAULT 'Mon – Sun: 12:00 PM – 12:30 AM',
  delivery_fee INTEGER NOT NULL DEFAULT 150,
  free_delivery_threshold INTEGER NOT NULL DEFAULT 3000,
  min_order_amount INTEGER NOT NULL DEFAULT 500,
  dine_in_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  prep_time_minutes INTEGER NOT NULL DEFAULT 35,
  instagram_url TEXT NOT NULL DEFAULT 'https://instagram.com/lazatrestaurantpk',
  facebook_url TEXT NOT NULL DEFAULT 'https://facebook.com/lazatrestaurantpk',
  jazzcash_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  easypaisa_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  bank_transfer_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  card_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  bank_account_title TEXT NOT NULL DEFAULT 'Lazat Hospitality Pvt Ltd',
  bank_name TEXT NOT NULL DEFAULT 'Meezan Bank Limited',
  bank_iban TEXT NOT NULL DEFAULT 'PK36MEZN0002010104829104'
);
