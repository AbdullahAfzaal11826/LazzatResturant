-- =============================================================================
-- LAZAT RESTAURANT — Migration 003: Supabase Storage Buckets & Initial Seed
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Storage Buckets (product-images, gallery-images, profile-images)
-- -----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('product-images', 'product-images', TRUE, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp']),
  ('gallery-images', 'gallery-images', TRUE, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp']),
  ('profile-images', 'profile-images', TRUE, 2097152, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO UPDATE
  SET public = EXCLUDED.public,
      file_size_limit = EXCLUDED.file_size_limit,
      allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Storage RLS Policies
DROP POLICY IF EXISTS "Public read product and gallery and profile images" ON storage.objects;
CREATE POLICY "Public read product and gallery and profile images"
  ON storage.objects FOR SELECT
  USING (bucket_id IN ('product-images', 'gallery-images', 'profile-images'));

DROP POLICY IF EXISTS "Admin upload product and gallery images" ON storage.objects;
CREATE POLICY "Admin upload product and gallery images"
  ON storage.objects FOR INSERT
  WITH CHECK (bucket_id IN ('product-images', 'gallery-images') AND public.is_admin());

DROP POLICY IF EXISTS "Admin update product and gallery images" ON storage.objects;
CREATE POLICY "Admin update product and gallery images"
  ON storage.objects FOR UPDATE
  USING (bucket_id IN ('product-images', 'gallery-images') AND public.is_admin());

DROP POLICY IF EXISTS "Admin delete product and gallery images" ON storage.objects;
CREATE POLICY "Admin delete product and gallery images"
  ON storage.objects FOR DELETE
  USING (bucket_id IN ('product-images', 'gallery-images') AND public.is_admin());

DROP POLICY IF EXISTS "Customers upload own profile image" ON storage.objects;
CREATE POLICY "Customers upload own profile image"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'profile-images'
    AND (public.is_admin() OR (auth.uid() IS NOT NULL AND (storage.foldername(name))[1] = auth.uid()::text))
  );

DROP POLICY IF EXISTS "Customers update own profile image" ON storage.objects;
CREATE POLICY "Customers update own profile image"
  ON storage.objects FOR UPDATE
  USING (
    bucket_id = 'profile-images'
    AND (public.is_admin() OR (auth.uid() IS NOT NULL AND (storage.foldername(name))[1] = auth.uid()::text))
  );

DROP POLICY IF EXISTS "Customers update/delete own profile image" ON storage.objects;
DROP POLICY IF EXISTS "Customers delete own profile image" ON storage.objects;
CREATE POLICY "Customers delete own profile image"
  ON storage.objects FOR DELETE
  USING (
    bucket_id = 'profile-images'
    AND (public.is_admin() OR (auth.uid() IS NOT NULL AND (storage.foldername(name))[1] = auth.uid()::text))
  );

-- -----------------------------------------------------------------------------
-- 2. Default Singletons (Restaurant, Loyalty, CRM Segmentation)
-- -----------------------------------------------------------------------------
INSERT INTO public.restaurant_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.loyalty_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.crm_segmentation_rules (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 3. Categories, Menu Dishes, Variants, Gallery & Initial Coupons (Idempotent)
-- -----------------------------------------------------------------------------
INSERT INTO public.categories (slug, name, description, display_order, is_active) VALUES
  ('karahi', 'Karahi', 'Iron-wok tossed karahis cooked fresh to order over high flame.', 1, TRUE),
  ('grilled-food', 'Grilled Food', 'Live charcoal-kissed tikkas, kababs, chomps, and grilled fish.', 2, TRUE),
  ('traditional-punjabi', 'Traditional Punjabi Food', 'Slow-simmered handis, daals, and heirloom Punjabi recipes.', 3, TRUE),
  ('naan-and-bread', 'Naan and Bread', 'Hand-stretched breads blistered in our clay tandoor.', 4, TRUE),
  ('sides-and-extras', 'Sides and Extras', 'Fresh raitas, chutneys, pickles, salads, and crisp fries.', 5, TRUE),
  ('drinks', 'Drinks', 'Traditional churned Punjabi lassis, margaritas, and chilled refreshments.', 6, TRUE),
  ('special-combos', 'Special Combos', 'Generous family platters and curated group feasts.', 7, TRUE)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.gallery_images (title, category, image_url, description, display_order, is_active)
SELECT v.title, v.category, v.image_url, v.description, v.display_order, TRUE
FROM (VALUES
  ('Signature Iron-Wok Chicken Karahi', 'Karahi', '/src/assets/images/hero_punjabi_karahi_1795440669704.jpg', 'Authentic Lahore iron-wok chicken karahi cooked over high flame.', 1),
  ('Charcoal BBQ Sizzler Platter', 'BBQ & Grills', '/src/assets/images/bbq_mixed_grill_1795440669776.jpg', 'Mixed charcoal tikkas, seekh kababs, and grilled cuts.', 2),
  ('Copper Pot Mutton Handi & Beef Karahi', 'Traditional Food', '/src/assets/images/mutton_handi_karahi_1795440669383.jpg', 'Slow-simmered copper pot handi and traditional Punjabi mains.', 3),
  ('Main Dining Hall & Brass Lanterns', 'Restaurant Interior', '/src/assets/images/restaurant_interior_dining_1795440669516.jpg', 'Warm family dining room with brass lanterns and plush booths.', 4),
  ('Royal Punjabi Family Dastarkhwan', 'Family Dining', '/src/assets/images/prod_grand_family_feast_1795535085016.jpg', 'Generous family feast crafted for shared celebrations.', 5),
  ('Lahori Chargrilled Fish & Tikka Skewers', 'BBQ & Grills', '/src/assets/images/grilled_fish_tikka_1795440669928.jpg', 'Freshwater Rahu marinated in ajwain and roasted cumin.', 6),
  ('Tandoori Roghni Naan & Sweet Lassi', 'Special Platters', '/src/assets/images/roghni_naan_lassi_1795440669247.jpg', 'Sesame-crusted tandoori naan served beside chilled Punjabi lassi.', 7)
) AS v(title, category, image_url, description, display_order)
WHERE NOT EXISTS (SELECT 1 FROM public.gallery_images LIMIT 1);

INSERT INTO public.coupons (code, title, discount_type, discount_value, minimum_order_amount, expiry_date, is_active)
VALUES
  ('LAZAT10', 'Welcome 10% Off', 'percentage', 10, 1500, '2027-12-31T23:59:59Z', TRUE),
  ('PUNJAB250', 'PKR 250 Flat Feast Offer', 'fixed', 250, 2000, '2027-12-31T23:59:59Z', TRUE)
ON CONFLICT (code) DO NOTHING;
