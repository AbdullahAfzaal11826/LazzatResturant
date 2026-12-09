-- =============================================================================
-- LAZAT RESTAURANT — Migration 002: Security, RLS, Triggers & Atomic RPCs
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Security Helper & Timestamp Triggers
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid()
      AND role IN ('admin', 'super_admin')
  );
$$;

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- Prevent customers from ever elevating their own role to admin via client UPDATE
CREATE OR REPLACE FUNCTION public.prevent_role_escalation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.role IS DISTINCT FROM OLD.role AND NOT public.is_admin() AND current_setting('role', true) <> 'service_role' THEN
    RAISE EXCEPTION 'Unauthorized: role changes require administrator privileges.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_profiles_role_guard ON public.profiles;
CREATE TRIGGER trg_profiles_role_guard
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.prevent_role_escalation();

DROP TRIGGER IF EXISTS trg_products_updated_at ON public.products;
CREATE TRIGGER trg_products_updated_at
  BEFORE UPDATE ON public.products
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_orders_updated_at ON public.orders;
CREATE TRIGGER trg_orders_updated_at
  BEFORE UPDATE ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_payments_updated_at ON public.payments;
CREATE TRIGGER trg_payments_updated_at
  BEFORE UPDATE ON public.payments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_complaints_updated_at ON public.complaints;
CREATE TRIGGER trg_complaints_updated_at
  BEFORE UPDATE ON public.complaints
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 2. Auto-Provision Profile, Loyalty & Preferences on Supabase Auth Signup
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_name TEXT;
  v_phone TEXT;
  v_phone_norm TEXT;
  v_marketing BOOLEAN;
BEGIN
  v_name := COALESCE(NULLIF(TRIM(NEW.raw_user_meta_data->>'full_name'), ''), split_part(COALESCE(NEW.email, 'Guest'), '@', 1));
  v_phone := COALESCE(TRIM(NEW.raw_user_meta_data->>'phone'), '');
  v_phone_norm := regexp_replace(v_phone, '[^0-9]', '', 'g');
  IF v_phone_norm LIKE '92%' AND length(v_phone_norm) >= 12 THEN
    v_phone_norm := '0' || substr(v_phone_norm, 3);
  END IF;
  v_marketing := COALESCE((NEW.raw_user_meta_data->>'marketing_consent')::BOOLEAN, FALSE);

  INSERT INTO public.profiles (id, full_name, email, phone, phone_normalized, role)
  VALUES (NEW.id, v_name, COALESCE(LOWER(NEW.email), ''), v_phone, v_phone_norm, 'customer')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.loyalty_accounts (customer_id, total_points, available_points, membership_level)
  VALUES (NEW.id, 0, 0, 'Bronze')
  ON CONFLICT (customer_id) DO NOTHING;

  INSERT INTO public.customer_preferences (customer_id, marketing_consent, communication_preference)
  VALUES (NEW.id, v_marketing, CASE WHEN v_marketing THEN 'both' ELSE 'none' END)
  ON CONFLICT (customer_id) DO NOTHING;

  INSERT INTO public.communication_preferences (customer_id, promotional_messages)
  VALUES (NEW.id, v_marketing)
  ON CONFLICT (customer_id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- -----------------------------------------------------------------------------
-- 3. Recalculate Customer CRM Stats, Tier & Segments
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.recalculate_customer_crm(p_customer_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_total_orders INTEGER := 0;
  v_total_spending INTEGER := 0;
  v_last_order TIMESTAMPTZ;
  v_first_order TIMESTAMPTZ;
  v_pref_payment TEXT := '';
  v_fav_cat TEXT := '';
  v_fav_prods JSONB := '[]'::jsonb;
  v_loyalty public.loyalty_settings%ROWTYPE;
  v_rules public.crm_segmentation_rules%ROWTYPE;
  v_tier TEXT := 'Bronze';
  v_segments JSONB := '[]'::jsonb;
  v_profile_created TIMESTAMPTZ;
BEGIN
  IF p_customer_id IS NULL THEN
    RETURN;
  END IF;

  SELECT * INTO v_loyalty FROM public.loyalty_settings WHERE id = 1;
  SELECT * INTO v_rules FROM public.crm_segmentation_rules WHERE id = 1;
  SELECT created_at INTO v_profile_created FROM public.profiles WHERE id = p_customer_id;

  SELECT
    COUNT(*)::INTEGER,
    COALESCE(SUM(total_amount), 0)::INTEGER,
    MAX(created_at),
    MIN(created_at)
  INTO v_total_orders, v_total_spending, v_last_order, v_first_order
  FROM public.orders
  WHERE customer_id = p_customer_id
    AND order_status <> 'Cancelled'
    AND payment_status <> 'Refunded';

  SELECT payment_method INTO v_pref_payment
  FROM public.orders
  WHERE customer_id = p_customer_id AND order_status <> 'Cancelled'
  GROUP BY payment_method
  ORDER BY COUNT(*) DESC
  LIMIT 1;

  SELECT c.name INTO v_fav_cat
  FROM public.order_items oi
  JOIN public.orders o ON o.id = oi.order_id
  JOIN public.products p ON p.id = oi.product_id
  JOIN public.categories c ON c.id = p.category_id
  WHERE o.customer_id = p_customer_id AND o.order_status <> 'Cancelled'
  GROUP BY c.name
  ORDER BY SUM(oi.quantity) DESC
  LIMIT 1;

  SELECT COALESCE(jsonb_agg(sub.product_name), '[]'::jsonb) INTO v_fav_prods
  FROM (
    SELECT oi.product_name
    FROM public.order_items oi
    JOIN public.orders o ON o.id = oi.order_id
    WHERE o.customer_id = p_customer_id AND o.order_status <> 'Cancelled'
    GROUP BY oi.product_name
    ORDER BY SUM(oi.quantity) DESC
    LIMIT 3
  ) sub;

  IF v_total_spending >= COALESCE(v_loyalty.vip_min_spending, 50000) OR v_total_orders >= COALESCE(v_loyalty.vip_min_orders, 12) THEN
    v_tier := 'VIP';
  ELSIF v_total_spending >= COALESCE(v_loyalty.gold_min_spending, 25000) OR v_total_orders >= COALESCE(v_loyalty.gold_min_orders, 7) THEN
    v_tier := 'Gold';
  ELSIF v_total_spending >= COALESCE(v_loyalty.silver_min_spending, 10000) OR v_total_orders >= COALESCE(v_loyalty.silver_min_orders, 3) THEN
    v_tier := 'Silver';
  ELSE
    v_tier := 'Bronze';
  END IF;

  INSERT INTO public.loyalty_accounts (customer_id, membership_level, updated_at)
  VALUES (p_customer_id, v_tier, NOW())
  ON CONFLICT (customer_id) DO UPDATE
    SET membership_level = EXCLUDED.membership_level,
        updated_at = NOW();

  IF v_total_orders <= 1 AND v_profile_created >= NOW() - (COALESCE(v_rules.new_customer_days, 30) || ' days')::INTERVAL THEN
    v_segments := v_segments || '["new"]'::jsonb;
  END IF;
  IF v_total_orders >= COALESCE(v_rules.regular_min_orders, 2) THEN
    v_segments := v_segments || '["regular"]'::jsonb;
  END IF;
  IF v_total_orders >= COALESCE(v_rules.loyal_min_orders, 5) THEN
    v_segments := v_segments || '["loyal"]'::jsonb;
  END IF;
  IF v_tier = 'VIP' THEN
    v_segments := v_segments || '["vip"]'::jsonb;
  END IF;
  IF v_total_spending >= COALESCE(v_rules.high_spending_min_pkr, 25000) THEN
    v_segments := v_segments || '["high_spending"]'::jsonb;
  END IF;
  IF (v_last_order IS NOT NULL AND v_last_order < NOW() - (COALESCE(v_rules.inactive_days, 45) || ' days')::INTERVAL)
     OR (v_last_order IS NULL AND v_profile_created < NOW() - (COALESCE(v_rules.inactive_days, 45) || ' days')::INTERVAL) THEN
    v_segments := v_segments || '["inactive"]'::jsonb;
  END IF;

  INSERT INTO public.customer_preferences (
    customer_id, favorite_category, favorite_products, total_orders, total_spending,
    last_order_at, preferred_payment_method, segments, updated_at
  ) VALUES (
    p_customer_id, COALESCE(v_fav_cat, ''), v_fav_prods, v_total_orders, v_total_spending,
    v_last_order, COALESCE(v_pref_payment, ''), v_segments, NOW()
  )
  ON CONFLICT (customer_id) DO UPDATE
    SET favorite_category = EXCLUDED.favorite_category,
        favorite_products = EXCLUDED.favorite_products,
        total_orders = EXCLUDED.total_orders,
        total_spending = EXCLUDED.total_spending,
        last_order_at = EXCLUDED.last_order_at,
        preferred_payment_method = EXCLUDED.preferred_payment_method,
        segments = EXCLUDED.segments,
        updated_at = NOW();
END;
$$;

-- -----------------------------------------------------------------------------
-- 4. Atomic Order Placement RPC (Server-verified pricing, coupons, points, idempotency)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.place_order_atomic(
  p_idempotency_key TEXT,
  p_customer_id UUID,
  p_customer_name TEXT,
  p_customer_phone TEXT,
  p_customer_email TEXT,
  p_delivery_address TEXT,
  p_city TEXT,
  p_special_instructions TEXT,
  p_order_type TEXT,
  p_payment_method TEXT,
  p_coupon_code TEXT,
  p_redeem_points INTEGER,
  p_items JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_existing_order public.orders%ROWTYPE;
  v_existing_items JSONB;
  v_settings public.restaurant_settings%ROWTYPE;
  v_loyalty_cfg public.loyalty_settings%ROWTYPE;
  v_item JSONB;
  v_prod public.products%ROWTYPE;
  v_var public.product_variants%ROWTYPE;
  v_unit_price INTEGER;
  v_var_label TEXT;
  v_qty INTEGER;
  v_line_total INTEGER;
  v_subtotal INTEGER := 0;
  v_discount_amount INTEGER := 0;
  v_coupon public.coupons%ROWTYPE;
  v_clean_coupon TEXT := UPPER(TRIM(COALESCE(p_coupon_code, '')));
  v_cust_used INTEGER := 0;
  v_cust_orders INTEGER := 0;
  v_cust_tier TEXT := 'Bronze';
  v_cust_dob DATE;
  v_eligible_item_match BOOLEAN := FALSE;
  v_points_redeemed INTEGER := 0;
  v_loyalty_discount INTEGER := 0;
  v_available_points INTEGER := 0;
  v_max_discount_pkr INTEGER;
  v_max_points_allowed INTEGER;
  v_delivery_fee INTEGER := 0;
  v_total_amount INTEGER := 0;
  v_est_minutes INTEGER := 35;
  v_order_number TEXT;
  v_order_id BIGINT;
  v_created_order public.orders%ROWTYPE;
  v_created_items JSONB;
  v_resolved_items JSONB := '[]'::jsonb;
BEGIN
  -- 1. Idempotency replay protection
  IF COALESCE(TRIM(p_idempotency_key), '') <> '' THEN
    SELECT * INTO v_existing_order FROM public.orders WHERE idempotency_key = TRIM(p_idempotency_key);
    IF FOUND THEN
      SELECT COALESCE(jsonb_agg(oi.*), '[]'::jsonb) INTO v_existing_items
      FROM public.order_items oi WHERE oi.order_id = v_existing_order.id;
      RETURN jsonb_build_object('order', to_jsonb(v_existing_order), 'items', v_existing_items, 'idempotentReplay', TRUE);
    END IF;
  END IF;

  IF p_items IS NULL OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Your cart is empty.';
  END IF;

  SELECT * INTO v_settings FROM public.restaurant_settings WHERE id = 1;
  SELECT * INTO v_loyalty_cfg FROM public.loyalty_settings WHERE id = 1;

  IF p_order_type = 'dine_in' AND NOT v_settings.dine_in_enabled THEN
    RAISE EXCEPTION 'Dine-in ordering is currently disabled.';
  END IF;

  -- 2. Resolve & verify every product & variant from database
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_qty := FLOOR(COALESCE((v_item->>'quantity')::NUMERIC, 0))::INTEGER;
    IF v_qty < 1 OR v_qty > 50 THEN
      RAISE EXCEPTION 'Invalid item quantity in cart.';
    END IF;

    SELECT * INTO v_prod FROM public.products WHERE id = (v_item->>'product_id')::BIGINT;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'One or more selected dishes no longer exist.';
    END IF;
    IF NOT v_prod.is_available THEN
      RAISE EXCEPTION '"%" is currently unavailable.', v_prod.name;
    END IF;

    IF COALESCE(NULLIF(v_item->>'variant_id', ''), '') <> '' THEN
      SELECT * INTO v_var
      FROM public.product_variants
      WHERE id = (v_item->>'variant_id')::BIGINT AND product_id = v_prod.id;
      IF NOT FOUND THEN
        RAISE EXCEPTION 'Selected portion for "%" is invalid.', v_prod.name;
      END IF;
      v_unit_price := v_var.price;
      v_var_label := v_var.label;
    ELSE
      SELECT * INTO v_var
      FROM public.product_variants
      WHERE product_id = v_prod.id
      ORDER BY sort_order ASC, id ASC
      LIMIT 1;
      IF FOUND THEN
        v_unit_price := v_var.price;
        v_var_label := v_var.label;
      ELSE
        v_unit_price := COALESCE(v_prod.discount_price, v_prod.price);
        v_var_label := 'Standard';
      END IF;
    END IF;

    v_line_total := v_unit_price * v_qty;
    v_subtotal := v_subtotal + v_line_total;

    v_resolved_items := v_resolved_items || jsonb_build_object(
      'product_id', v_prod.id,
      'category_id', v_prod.category_id,
      'product_name', v_prod.name,
      'selected_variant', v_var_label,
      'unit_price', v_unit_price,
      'quantity', v_qty,
      'special_instructions', LEFT(COALESCE(v_item->>'special_instructions', ''), 250),
      'total_price', v_line_total
    );
  END LOOP;

  IF v_subtotal < v_settings.min_order_amount THEN
    RAISE EXCEPTION 'Minimum order amount is PKR %.', v_settings.min_order_amount;
  END IF;

  -- 3. Server-side coupon validation (with row lock)
  IF v_clean_coupon <> '' THEN
    SELECT * INTO v_coupon FROM public.coupons WHERE code = v_clean_coupon FOR UPDATE;
    IF NOT FOUND OR NOT v_coupon.is_active THEN
      RAISE EXCEPTION 'Coupon code is invalid or inactive.';
    END IF;
    IF v_coupon.start_date IS NOT NULL AND NOW() < v_coupon.start_date THEN
      RAISE EXCEPTION 'This coupon is not active yet.';
    END IF;
    IF v_coupon.expiry_date IS NOT NULL AND NOW() > v_coupon.expiry_date THEN
      RAISE EXCEPTION 'This coupon has expired.';
    END IF;
    IF v_subtotal < v_coupon.minimum_order_amount THEN
      RAISE EXCEPTION 'Minimum order of PKR % required for this coupon.', v_coupon.minimum_order_amount;
    END IF;
    IF v_coupon.usage_limit IS NOT NULL AND v_coupon.used_count >= v_coupon.usage_limit THEN
      RAISE EXCEPTION 'This promotional coupon has reached its maximum redemptions.';
    END IF;

    IF v_coupon.per_customer_limit > 0 THEN
      IF p_customer_id IS NOT NULL THEN
        SELECT COUNT(*)::INTEGER INTO v_cust_used
        FROM public.coupon_redemptions
        WHERE coupon_id = v_coupon.id AND customer_id = p_customer_id;
        IF v_cust_used >= v_coupon.per_customer_limit THEN
          RAISE EXCEPTION 'You have already used this coupon the maximum number of times.';
        END IF;
      ELSIF v_coupon.eligibility_type <> 'all' THEN
        RAISE EXCEPTION 'Please sign in to apply this personalized coupon.';
      END IF;
    END IF;

    IF v_coupon.eligibility_type <> 'all' THEN
      IF p_customer_id IS NULL THEN
        RAISE EXCEPTION 'Please sign in to verify eligibility for this coupon.';
      END IF;

      SELECT total_orders INTO v_cust_orders FROM public.customer_preferences WHERE customer_id = p_customer_id;
      SELECT membership_level INTO v_cust_tier FROM public.loyalty_accounts WHERE customer_id = p_customer_id;
      SELECT date_of_birth INTO v_cust_dob FROM public.profiles WHERE id = p_customer_id;

      IF v_coupon.eligibility_type = 'specific_customer' AND v_coupon.target_customer_id IS DISTINCT FROM p_customer_id THEN
        RAISE EXCEPTION 'This exclusive voucher is issued to a specific customer account.';
      ELSIF v_coupon.eligibility_type = 'new_customer' AND COALESCE(v_cust_orders, 0) > 0 THEN
        RAISE EXCEPTION 'This welcome offer is exclusively for first-time customers.';
      ELSIF v_coupon.eligibility_type = 'returning' AND COALESCE(v_cust_orders, 0) < 1 THEN
        RAISE EXCEPTION 'This reward is reserved for returning guests.';
      ELSIF v_coupon.eligibility_type = 'vip' AND COALESCE(v_cust_tier, 'Bronze') <> 'VIP' THEN
        RAISE EXCEPTION 'This voucher is exclusive to VIP loyalty members.';
      ELSIF v_coupon.eligibility_type = 'gold_plus' AND COALESCE(v_cust_tier, 'Bronze') NOT IN ('Gold', 'VIP') THEN
        RAISE EXCEPTION 'This offer is reserved for Gold and VIP members.';
      ELSIF v_coupon.eligibility_type = 'birthday' AND (v_cust_dob IS NULL OR to_char(v_cust_dob, 'MM') <> to_char(CURRENT_DATE, 'MM')) THEN
        RAISE EXCEPTION 'This birthday reward is valid during your birth month.';
      ELSIF v_coupon.eligibility_type = 'category_dish' THEN
        SELECT EXISTS (
          SELECT 1 FROM jsonb_array_elements(v_resolved_items) ri
          WHERE (v_coupon.target_product_id IS NOT NULL AND (ri->>'product_id')::BIGINT = v_coupon.target_product_id)
             OR (v_coupon.target_category_id IS NOT NULL AND (ri->>'category_id')::BIGINT = v_coupon.target_category_id)
        ) INTO v_eligible_item_match;
        IF NOT v_eligible_item_match THEN
          RAISE EXCEPTION 'Add the eligible dish or category item to apply this voucher.';
        END IF;
      END IF;
    END IF;

    IF v_coupon.discount_type = 'percentage' THEN
      v_discount_amount := ROUND((v_subtotal * v_coupon.discount_value) / 100.0)::INTEGER;
      IF v_coupon.maximum_discount IS NOT NULL AND v_discount_amount > v_coupon.maximum_discount THEN
        v_discount_amount := v_coupon.maximum_discount;
      END IF;
    ELSE
      v_discount_amount := LEAST(v_subtotal, v_coupon.discount_value);
    END IF;
  END IF;

  -- 4. Loyalty Point Redemption (atomic row lock)
  IF COALESCE(p_redeem_points, 0) > 0 THEN
    IF p_customer_id IS NULL THEN
      RAISE EXCEPTION 'Please sign in to redeem loyalty points.';
    END IF;
    SELECT available_points INTO v_available_points
    FROM public.loyalty_accounts
    WHERE customer_id = p_customer_id
    FOR UPDATE;

    IF p_redeem_points < v_loyalty_cfg.min_redeem_points THEN
      RAISE EXCEPTION 'Minimum % loyalty points required to redeem.', v_loyalty_cfg.min_redeem_points;
    END IF;
    IF p_redeem_points > COALESCE(v_available_points, 0) THEN
      RAISE EXCEPTION 'Insufficient loyalty points balance.';
    END IF;

    v_max_discount_pkr := FLOOR((GREATEST(0, v_subtotal - v_discount_amount) * v_loyalty_cfg.max_redeem_percent) / 100.0)::INTEGER;
    v_max_points_allowed := FLOOR(v_max_discount_pkr::NUMERIC / GREATEST(1, v_loyalty_cfg.point_redemption_value_pkr))::INTEGER;
    IF v_max_points_allowed <= 0 THEN
      RAISE EXCEPTION 'Order total is too low for loyalty point redemption.';
    END IF;
    IF p_redeem_points > v_max_points_allowed THEN
      RAISE EXCEPTION 'You can redeem up to % points on this order.', v_max_points_allowed;
    END IF;

    v_points_redeemed := p_redeem_points;
    v_loyalty_discount := v_points_redeemed * v_loyalty_cfg.point_redemption_value_pkr;
  END IF;

  -- 5. Compute Delivery Fee & Total
  IF p_order_type = 'delivery' AND v_subtotal < v_settings.free_delivery_threshold THEN
    v_delivery_fee := v_settings.delivery_fee;
  ELSE
    v_delivery_fee := 0;
  END IF;

  v_total_amount := GREATEST(0, v_subtotal - v_discount_amount - v_loyalty_discount + v_delivery_fee);
  v_est_minutes := CASE WHEN p_order_type = 'delivery' THEN v_settings.prep_time_minutes + 15 ELSE v_settings.prep_time_minutes END;
  v_order_number := 'LZT-' || to_char(NOW(), 'YYMM') || '-' || UPPER(substr(encode(gen_random_bytes(2), 'hex'), 1, 4));

  INSERT INTO public.orders (
    order_number, idempotency_key, customer_id,
    subtotal, discount_amount, loyalty_points_redeemed, loyalty_discount_amount,
    delivery_fee, total_amount, order_type, payment_method, payment_status, order_status,
    coupon_code, delivery_address, city, customer_name, customer_phone, customer_email,
    special_instructions, estimated_minutes
  ) VALUES (
    v_order_number, NULLIF(TRIM(p_idempotency_key), ''), p_customer_id,
    v_subtotal, v_discount_amount, v_points_redeemed, v_loyalty_discount,
    v_delivery_fee, v_total_amount, p_order_type, p_payment_method, 'Pending', 'Pending',
    v_clean_coupon, TRIM(COALESCE(p_delivery_address, '')), TRIM(COALESCE(p_city, 'Lahore')),
    TRIM(p_customer_name), TRIM(p_customer_phone), LOWER(TRIM(COALESCE(p_customer_email, ''))),
    LEFT(TRIM(COALESCE(p_special_instructions, '')), 500), v_est_minutes
  ) RETURNING * INTO v_created_order;

  v_order_id := v_created_order.id;

  -- Insert Order Items & increment product popularity
  FOR v_item IN SELECT * FROM jsonb_array_elements(v_resolved_items)
  LOOP
    INSERT INTO public.order_items (
      order_id, product_id, product_name, selected_variant,
      quantity, unit_price, total_price, special_instructions
    ) VALUES (
      v_order_id, (v_item->>'product_id')::BIGINT, v_item->>'product_name', v_item->>'selected_variant',
      (v_item->>'quantity')::INTEGER, (v_item->>'unit_price')::INTEGER, (v_item->>'total_price')::INTEGER,
      v_item->>'special_instructions'
    );

    UPDATE public.products
    SET popularity_score = popularity_score + (v_item->>'quantity')::INTEGER
    WHERE id = (v_item->>'product_id')::BIGINT;
  END LOOP;

  -- Record coupon usage
  IF v_clean_coupon <> '' AND v_coupon.id IS NOT NULL THEN
    UPDATE public.coupons SET used_count = used_count + 1 WHERE id = v_coupon.id;
    INSERT INTO public.coupon_redemptions (coupon_id, customer_id, order_id)
    VALUES (v_coupon.id, p_customer_id, v_order_id)
    ON CONFLICT DO NOTHING;
  END IF;

  -- Deduct redeemed loyalty points
  IF v_points_redeemed > 0 AND p_customer_id IS NOT NULL THEN
    UPDATE public.loyalty_accounts
    SET available_points = GREATEST(0, available_points - v_points_redeemed), updated_at = NOW()
    WHERE customer_id = p_customer_id;

    INSERT INTO public.loyalty_transactions (
      customer_id, order_id, points, transaction_type, description, idempotency_key, created_by
    ) VALUES (
      p_customer_id, v_order_id, -v_points_redeemed, 'redeem_order',
      'Redeemed for PKR ' || v_loyalty_discount || ' discount on ' || v_order_number,
      'redeem-order-' || v_order_id, p_customer_id
    );
  END IF;

  -- Create initial payment record
  INSERT INTO public.payments (
    order_id, customer_id, payment_method, transaction_reference, idempotency_key,
    amount, payment_status, mode
  ) VALUES (
    v_order_id, p_customer_id, p_payment_method,
    CASE WHEN p_payment_method IN ('cod', 'cash_pickup') THEN 'CASH-' || v_order_number ELSE NULL END,
    'init-' || v_order_number,
    v_total_amount, 'Pending',
    CASE WHEN p_payment_method IN ('cod', 'cash_pickup', 'bank_transfer') THEN 'live' ELSE 'sandbox' END
  );

  IF p_customer_id IS NOT NULL THEN
    PERFORM public.recalculate_customer_crm(p_customer_id);
  END IF;

  SELECT COALESCE(jsonb_agg(oi.*), '[]'::jsonb) INTO v_created_items
  FROM public.order_items oi WHERE oi.order_id = v_order_id;

  RETURN jsonb_build_object('order', to_jsonb(v_created_order), 'items', v_created_items, 'idempotentReplay', FALSE);
END;
$$;

-- -----------------------------------------------------------------------------
-- 5. Idempotent Loyalty Award & Reversal RPCs
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.process_order_loyalty_completion(p_order_id BIGINT, p_actor_id UUID DEFAULT NULL)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order public.orders%ROWTYPE;
  v_cfg public.loyalty_settings%ROWTYPE;
  v_points_earned INTEGER := 0;
  v_ret_bonus INTEGER := 0;
  v_total_awarded INTEGER := 0;
  v_completed_count INTEGER := 0;
  v_idem_earn TEXT;
  v_idem_ret TEXT;
BEGIN
  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND OR v_order.customer_id IS NULL THEN
    RETURN 0;
  END IF;
  IF v_order.order_status <> 'Delivered' OR v_order.payment_status IN ('Failed', 'Refunded') THEN
    RETURN 0;
  END IF;

  SELECT * INTO v_cfg FROM public.loyalty_settings WHERE id = 1;
  v_idem_earn := 'earn-order-' || v_order.id;

  IF NOT EXISTS (SELECT 1 FROM public.loyalty_transactions WHERE idempotency_key = v_idem_earn) THEN
    v_points_earned := GREATEST(0, FLOOR((GREATEST(0, v_order.total_amount - v_order.delivery_fee) / 100.0) * v_cfg.points_per_100_pkr)::INTEGER);
    IF v_points_earned > 0 THEN
      INSERT INTO public.loyalty_accounts (customer_id)
      VALUES (v_order.customer_id)
      ON CONFLICT (customer_id) DO NOTHING;

      INSERT INTO public.loyalty_transactions (customer_id, order_id, points, transaction_type, description, idempotency_key, created_by)
      VALUES (v_order.customer_id, v_order.id, v_points_earned, 'earn_order',
              'Earned ' || v_points_earned || ' points from order ' || v_order.order_number, v_idem_earn, p_actor_id);

      UPDATE public.loyalty_accounts
      SET total_points = total_points + v_points_earned,
          available_points = available_points + v_points_earned,
          updated_at = NOW()
      WHERE customer_id = v_order.customer_id;

      UPDATE public.orders SET loyalty_points_earned = v_points_earned WHERE id = v_order.id;
      v_total_awarded := v_total_awarded + v_points_earned;
    END IF;
  END IF;

  -- Returning customer milestone bonus on 2nd completed order
  SELECT COUNT(*)::INTEGER INTO v_completed_count
  FROM public.orders
  WHERE customer_id = v_order.customer_id AND order_status = 'Delivered' AND payment_status <> 'Refunded';

  v_idem_ret := 'returning-bonus-' || v_order.customer_id::TEXT;
  IF v_completed_count >= 2 AND v_cfg.returning_bonus_points > 0
     AND NOT EXISTS (SELECT 1 FROM public.loyalty_transactions WHERE idempotency_key = v_idem_ret) THEN
    v_ret_bonus := v_cfg.returning_bonus_points;
    INSERT INTO public.loyalty_transactions (customer_id, order_id, points, transaction_type, description, idempotency_key, created_by)
    VALUES (v_order.customer_id, v_order.id, v_ret_bonus, 'bonus_returning',
            'Welcome back! Returning guest bonus (' || v_ret_bonus || ' pts)', v_idem_ret, p_actor_id);
    UPDATE public.loyalty_accounts
    SET total_points = total_points + v_ret_bonus,
        available_points = available_points + v_ret_bonus,
        updated_at = NOW()
    WHERE customer_id = v_order.customer_id;
    v_total_awarded := v_total_awarded + v_ret_bonus;
  END IF;

  PERFORM public.recalculate_customer_crm(v_order.customer_id);
  RETURN v_total_awarded;
END;
$$;

CREATE OR REPLACE FUNCTION public.reverse_order_loyalty(p_order_id BIGINT, p_actor_id UUID DEFAULT NULL)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order public.orders%ROWTYPE;
  v_earn_tx public.loyalty_transactions%ROWTYPE;
  v_redeem_tx public.loyalty_transactions%ROWTYPE;
  v_rev_key TEXT;
  v_refund_key TEXT;
BEGIN
  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND OR v_order.customer_id IS NULL THEN
    RETURN;
  END IF;

  SELECT * INTO v_earn_tx FROM public.loyalty_transactions WHERE idempotency_key = 'earn-order-' || v_order.id;
  v_rev_key := 'reverse-earn-' || v_order.id;
  IF FOUND AND v_earn_tx.points > 0 AND NOT EXISTS (SELECT 1 FROM public.loyalty_transactions WHERE idempotency_key = v_rev_key) THEN
    INSERT INTO public.loyalty_transactions (customer_id, order_id, points, transaction_type, description, idempotency_key, created_by)
    VALUES (v_order.customer_id, v_order.id, -v_earn_tx.points, 'reversal_cancelled',
            'Reversed ' || v_earn_tx.points || ' points for cancelled/refunded ' || v_order.order_number, v_rev_key, p_actor_id);
    UPDATE public.loyalty_accounts
    SET available_points = GREATEST(0, available_points - v_earn_tx.points), updated_at = NOW()
    WHERE customer_id = v_order.customer_id;
    UPDATE public.orders SET loyalty_points_earned = 0 WHERE id = v_order.id;
  END IF;

  SELECT * INTO v_redeem_tx FROM public.loyalty_transactions WHERE idempotency_key = 'redeem-order-' || v_order.id;
  v_refund_key := 'refund-redeem-' || v_order.id;
  IF FOUND AND v_redeem_tx.points < 0 AND NOT EXISTS (SELECT 1 FROM public.loyalty_transactions WHERE idempotency_key = v_refund_key) THEN
    INSERT INTO public.loyalty_transactions (customer_id, order_id, points, transaction_type, description, idempotency_key, created_by)
    VALUES (v_order.customer_id, v_order.id, ABS(v_redeem_tx.points), 'reversal_cancelled',
            'Restored ' || ABS(v_redeem_tx.points) || ' redeemed points for cancelled ' || v_order.order_number, v_refund_key, p_actor_id);
    UPDATE public.loyalty_accounts
    SET available_points = available_points + ABS(v_redeem_tx.points), updated_at = NOW()
    WHERE customer_id = v_order.customer_id;
  END IF;

  PERFORM public.recalculate_customer_crm(v_order.customer_id);
END;
$$;

-- -----------------------------------------------------------------------------
-- 6. Row Level Security (RLS) Policies on Every Table
-- -----------------------------------------------------------------------------
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_variants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_addresses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reservations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.blocked_slots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coupons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coupon_redemptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.loyalty_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.loyalty_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.loyalty_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crm_segmentation_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gallery_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.complaints ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.communication_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.marketing_campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.communication_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crm_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.restaurant_settings ENABLE ROW LEVEL SECURITY;

-- Profiles
DROP POLICY IF EXISTS "Users read own profile or admin" ON public.profiles;
CREATE POLICY "Users read own profile or admin" ON public.profiles
  FOR SELECT USING (auth.uid() = id OR public.is_admin());

DROP POLICY IF EXISTS "Users update own profile" ON public.profiles;
CREATE POLICY "Users update own profile" ON public.profiles
  FOR UPDATE USING (auth.uid() = id OR public.is_admin())
  WITH CHECK (auth.uid() = id OR public.is_admin());

-- Categories & Products & Variants (Public read active; Admin full write)
DROP POLICY IF EXISTS "Public read active categories" ON public.categories;
CREATE POLICY "Public read active categories" ON public.categories
  FOR SELECT USING (is_active = TRUE OR public.is_admin());

DROP POLICY IF EXISTS "Admin manage categories" ON public.categories;
CREATE POLICY "Admin manage categories" ON public.categories
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Public read products" ON public.products;
CREATE POLICY "Public read products" ON public.products
  FOR SELECT USING (TRUE);

DROP POLICY IF EXISTS "Admin manage products" ON public.products;
CREATE POLICY "Admin manage products" ON public.products
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Public read product variants" ON public.product_variants;
CREATE POLICY "Public read product variants" ON public.product_variants
  FOR SELECT USING (TRUE);

DROP POLICY IF EXISTS "Admin manage product variants" ON public.product_variants;
CREATE POLICY "Admin manage product variants" ON public.product_variants
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Customer Addresses
DROP POLICY IF EXISTS "Customers manage own addresses" ON public.customer_addresses;
CREATE POLICY "Customers manage own addresses" ON public.customer_addresses
  FOR ALL USING (auth.uid() = customer_id OR public.is_admin())
  WITH CHECK (auth.uid() = customer_id OR public.is_admin());

-- Orders & Order Items
DROP POLICY IF EXISTS "Customers read own orders" ON public.orders;
CREATE POLICY "Customers read own orders" ON public.orders
  FOR SELECT USING (auth.uid() = customer_id OR public.is_admin());

DROP POLICY IF EXISTS "Admin manage orders" ON public.orders;
CREATE POLICY "Admin manage orders" ON public.orders
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Customers read own order items" ON public.order_items;
CREATE POLICY "Customers read own order items" ON public.order_items
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_id AND (o.customer_id = auth.uid() OR public.is_admin())
    )
  );

DROP POLICY IF EXISTS "Admin manage order items" ON public.order_items;
CREATE POLICY "Admin manage order items" ON public.order_items
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Payments
DROP POLICY IF EXISTS "Customers read own payments" ON public.payments;
CREATE POLICY "Customers read own payments" ON public.payments
  FOR SELECT USING (auth.uid() = customer_id OR public.is_admin());

DROP POLICY IF EXISTS "Admin manage payments" ON public.payments;
CREATE POLICY "Admin manage payments" ON public.payments
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Reservations & Blocked Slots
DROP POLICY IF EXISTS "Customers read own reservations" ON public.reservations;
CREATE POLICY "Customers read own reservations" ON public.reservations
  FOR SELECT USING (auth.uid() = customer_id OR public.is_admin());

DROP POLICY IF EXISTS "Eligible customers create reservations" ON public.reservations;
CREATE POLICY "Eligible customers create reservations" ON public.reservations
  FOR INSERT WITH CHECK (customer_id IS NULL OR auth.uid() = customer_id OR public.is_admin());

DROP POLICY IF EXISTS "Admin manage reservations" ON public.reservations;
CREATE POLICY "Admin manage reservations" ON public.reservations
  FOR UPDATE USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Public read blocked slots" ON public.blocked_slots;
CREATE POLICY "Public read blocked slots" ON public.blocked_slots
  FOR SELECT USING (TRUE);

DROP POLICY IF EXISTS "Admin manage blocked slots" ON public.blocked_slots;
CREATE POLICY "Admin manage blocked slots" ON public.blocked_slots
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Reviews
DROP POLICY IF EXISTS "Public read approved reviews" ON public.reviews;
CREATE POLICY "Public read approved reviews" ON public.reviews
  FOR SELECT USING ((is_approved = TRUE AND feedback_type = 'review') OR auth.uid() = customer_id OR public.is_admin());

DROP POLICY IF EXISTS "Eligible customers insert reviews" ON public.reviews;
CREATE POLICY "Eligible customers insert reviews" ON public.reviews
  FOR INSERT WITH CHECK (
    auth.uid() = customer_id
    AND (
      feedback_type <> 'review'
      OR EXISTS (
        SELECT 1 FROM public.orders o
        WHERE o.id = order_id AND o.customer_id = auth.uid() AND o.order_status = 'Delivered'
      )
    )
  );

DROP POLICY IF EXISTS "Admin manage reviews" ON public.reviews;
CREATE POLICY "Admin manage reviews" ON public.reviews
  FOR UPDATE USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Coupons & Redemptions
DROP POLICY IF EXISTS "Admin manage coupons" ON public.coupons;
CREATE POLICY "Admin manage coupons" ON public.coupons
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Customers read own coupon redemptions" ON public.coupon_redemptions;
CREATE POLICY "Customers read own coupon redemptions" ON public.coupon_redemptions
  FOR SELECT USING (auth.uid() = customer_id OR public.is_admin());

-- Loyalty (Customers read-only; never self-modify points or tier!)
DROP POLICY IF EXISTS "Public read loyalty config" ON public.loyalty_settings;
CREATE POLICY "Public read loyalty config" ON public.loyalty_settings
  FOR SELECT USING (TRUE);

DROP POLICY IF EXISTS "Admin update loyalty config" ON public.loyalty_settings;
CREATE POLICY "Admin update loyalty config" ON public.loyalty_settings
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Customers read own loyalty account" ON public.loyalty_accounts;
CREATE POLICY "Customers read own loyalty account" ON public.loyalty_accounts
  FOR SELECT USING (auth.uid() = customer_id OR public.is_admin());

DROP POLICY IF EXISTS "Customers read own loyalty transactions" ON public.loyalty_transactions;
CREATE POLICY "Customers read own loyalty transactions" ON public.loyalty_transactions
  FOR SELECT USING (auth.uid() = customer_id OR public.is_admin());

-- CRM Preferences, Segmentation, Campaigns, Logs, Audit (Admin protected)
DROP POLICY IF EXISTS "Admin manage segmentation rules" ON public.crm_segmentation_rules;
CREATE POLICY "Admin manage segmentation rules" ON public.crm_segmentation_rules
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Customers read own crm summary or admin" ON public.customer_preferences;
CREATE POLICY "Customers read own crm summary or admin" ON public.customer_preferences
  FOR SELECT USING (auth.uid() = customer_id OR public.is_admin());

DROP POLICY IF EXISTS "Admin manage customer preferences" ON public.customer_preferences;
CREATE POLICY "Admin manage customer preferences" ON public.customer_preferences
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Gallery
DROP POLICY IF EXISTS "Public read active gallery" ON public.gallery_images;
CREATE POLICY "Public read active gallery" ON public.gallery_images
  FOR SELECT USING (is_active = TRUE OR public.is_admin());

DROP POLICY IF EXISTS "Admin manage gallery" ON public.gallery_images;
CREATE POLICY "Admin manage gallery" ON public.gallery_images
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Complaints
DROP POLICY IF EXISTS "Customers read/create own complaints" ON public.complaints;
CREATE POLICY "Customers read/create own complaints" ON public.complaints
  FOR SELECT USING (auth.uid() = customer_id OR public.is_admin());

DROP POLICY IF EXISTS "Customers submit complaints" ON public.complaints;
CREATE POLICY "Customers submit complaints" ON public.complaints
  FOR INSERT WITH CHECK (auth.uid() = customer_id OR public.is_admin());

DROP POLICY IF EXISTS "Admin manage complaints" ON public.complaints;
CREATE POLICY "Admin manage complaints" ON public.complaints
  FOR UPDATE USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Communication Preferences & Marketing Logs
DROP POLICY IF EXISTS "Customers manage own communication preferences" ON public.communication_preferences;
CREATE POLICY "Customers manage own communication preferences" ON public.communication_preferences
  FOR ALL USING (auth.uid() = customer_id OR public.is_admin())
  WITH CHECK (auth.uid() = customer_id OR public.is_admin());

DROP POLICY IF EXISTS "Admin only campaigns" ON public.marketing_campaigns;
CREATE POLICY "Admin only campaigns" ON public.marketing_campaigns
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admin only communication logs" ON public.communication_logs;
CREATE POLICY "Admin only communication logs" ON public.communication_logs
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admin only audit logs" ON public.crm_audit_logs;
CREATE POLICY "Admin only audit logs" ON public.crm_audit_logs
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Restaurant Settings
DROP POLICY IF EXISTS "Public read restaurant settings" ON public.restaurant_settings;
CREATE POLICY "Public read restaurant settings" ON public.restaurant_settings
  FOR SELECT USING (TRUE);

DROP POLICY IF EXISTS "Admin update restaurant settings" ON public.restaurant_settings;
CREATE POLICY "Admin update restaurant settings" ON public.restaurant_settings
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- -----------------------------------------------------------------------------
-- 7. Enable Supabase Realtime on Live Operational Tables
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'orders'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.orders;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'products'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.products;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'product_variants'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.product_variants;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'categories'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.categories;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'reservations'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.reservations;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'complaints'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.complaints;
  END IF;
END;
$$;
