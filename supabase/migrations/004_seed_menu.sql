-- =============================================================================
-- LAZAT RESTAURANT — Migration 004: Complete Authentic Punjabi Menu Seed (50 Dishes)
-- =============================================================================
-- Idempotent seed script for all 50 Punjabi dishes across 7 categories with exact
-- 1-to-1 matched photography and product variants.

DO $$
DECLARE
  v_cat_karahi BIGINT;
  v_cat_grilled BIGINT;
  v_cat_punjabi BIGINT;
  v_cat_naan BIGINT;
  v_cat_sides BIGINT;
  v_cat_drinks BIGINT;
  v_cat_combos BIGINT;
BEGIN
  SELECT id INTO v_cat_karahi FROM public.categories WHERE slug = 'karahi';
  SELECT id INTO v_cat_grilled FROM public.categories WHERE slug = 'grilled-food';
  SELECT id INTO v_cat_punjabi FROM public.categories WHERE slug = 'traditional-punjabi';
  SELECT id INTO v_cat_naan FROM public.categories WHERE slug = 'naan-and-bread';
  SELECT id INTO v_cat_sides FROM public.categories WHERE slug = 'sides-and-extras';
  SELECT id INTO v_cat_drinks FROM public.categories WHERE slug = 'drinks';
  SELECT id INTO v_cat_combos FROM public.categories WHERE slug = 'special-combos';

  IF v_cat_karahi IS NULL OR v_cat_combos IS NULL THEN
    RAISE EXCEPTION 'Menu categories not found. Please run 003_storage_and_seed.sql before 004_seed_menu.sql.';
  END IF;

  -- Helper pattern: insert product ON CONFLICT DO NOTHING, fetch id, seed variants if none exist
  CREATE TEMP TABLE IF NOT EXISTS _seed_menu_items (
    cat_id BIGINT,
    slug TEXT,
    name TEXT,
    description TEXT,
    price INTEGER,
    image_url TEXT,
    is_popular BOOLEAN,
    is_featured BOOLEAN,
    popularity_score INTEGER,
    portion_type TEXT,
    preparation_time INTEGER,
    variants JSONB
  ) ON COMMIT DROP;

  TRUNCATE TABLE _seed_menu_items;

  INSERT INTO _seed_menu_items VALUES
    -- CATEGORY 1: KARAHI
    (v_cat_karahi, 'chicken-karahi', 'Chicken Karahi',
      'Signature bone-in chicken wok-seared with vine-ripened tomatoes, crushed coriander, green chilies, and fresh ginger.',
      1450, '/src/assets/images/prod_chicken_karahi_1795534899889.jpg', TRUE, TRUE, 99, 'karahi', 30,
      '[{"label":"Half (500g)","price":1450},{"label":"Full (1kg)","price":2750}]'::jsonb),
    (v_cat_karahi, 'chicken-white-karahi', 'Chicken White Karahi',
      'Velvety yogurt, fresh cream, white pepper, and toasted cumin simmered gently with tender chicken.',
      1550, '/src/assets/images/dish_white_karahi_1795534499225.jpg', TRUE, FALSE, 92, 'karahi', 30,
      '[{"label":"Half (500g)","price":1550},{"label":"Full (1kg)","price":2900}]'::jsonb),
    (v_cat_karahi, 'chicken-black-pepper-karahi', 'Chicken Black Pepper Karahi',
      'Coarsely cracked Tellicherry black pepper, caramelized onions, and rich tomato masala.',
      1550, '/src/assets/images/prod_black_pepper_karahi_1795534961428.jpg', FALSE, FALSE, 85, 'karahi', 30,
      '[{"label":"Half (500g)","price":1550},{"label":"Full (1kg)","price":2900}]'::jsonb),
    (v_cat_karahi, 'chicken-green-karahi', 'Chicken Green Karahi',
      'Aromatic emerald masala of fresh cilantro, mint, green chilies, and roasted garlic.',
      1550, '/src/assets/images/dish_green_karahi_1795534567833.jpg', FALSE, FALSE, 82, 'karahi', 30,
      '[{"label":"Half (500g)","price":1550},{"label":"Full (1kg)","price":2900}]'::jsonb),
    (v_cat_karahi, 'chicken-shinwari-karahi', 'Chicken Shinwari Karahi',
      'Minimalist frontier-style karahi seared in pure oil with fresh tomatoes, salt, and whole green chilies.',
      1500, '/src/assets/images/prod_shinwari_karahi_1795534962074.jpg', TRUE, FALSE, 94, 'karahi', 28,
      '[{"label":"Half (500g)","price":1500},{"label":"Full (1kg)","price":2850}]'::jsonb),
    (v_cat_karahi, 'beef-karahi', 'Beef Karahi',
      'Slow-tenderized prime beef cuts finished in a fiery iron karahi with ginger juliennes and garam masala.',
      1850, '/src/assets/images/prod_beef_karahi_1795534900541.jpg', TRUE, TRUE, 95, 'karahi', 40,
      '[{"label":"Half (500g)","price":1850},{"label":"Full (1kg)","price":3500}]'::jsonb),
    (v_cat_karahi, 'beef-white-karahi', 'Beef White Karahi',
      'Succulent boneless beef folded into a mild, fragrant cream and roasted almond white gravy.',
      1950, '/src/assets/images/prod_beef_white_karahi_1795534961946.jpg', FALSE, FALSE, 84, 'karahi', 40,
      '[{"label":"Half (500g)","price":1950},{"label":"Full (1kg)","price":3700}]'::jsonb),
    (v_cat_karahi, 'mutton-karahi', 'Mutton Karahi',
      'Fresh local goat mutton seared with ripe red tomatoes, crushed black pepper, and desi ghee finish.',
      2350, '/src/assets/images/prod_mutton_karahi_1795534900693.jpg', TRUE, TRUE, 98, 'karahi', 40,
      '[{"label":"Half (500g)","price":2350},{"label":"Full (1kg)","price":4500}]'::jsonb),
    (v_cat_karahi, 'mutton-shinwari-karahi', 'Mutton Shinwari Karahi',
      'Tender mutton chops and shoulder cuts flash-cooked in traditional Shinwari style with blistered tomatoes.',
      2450, '/src/assets/images/prod_mutton_shinwari_karahi_1795534962268.jpg', FALSE, FALSE, 90, 'karahi', 40,
      '[{"label":"Half (500g)","price":2450},{"label":"Full (1kg)","price":4700}]'::jsonb),

    -- CATEGORY 2: GRILLED FOOD
    (v_cat_grilled, 'grilled-fish', 'Grilled Fish',
      'Lahori-spiced freshwater Rahu fillets marinated in ajwain, garlic, and roasted cumin, grilled over live embers.',
      1650, '/src/assets/images/prod_grilled_fish_1795534901601.jpg', TRUE, TRUE, 96, 'qty', 25,
      '[{"label":"Half (500g)","price":1650},{"label":"Full (1kg)","price":3150}]'::jsonb),
    (v_cat_grilled, 'fish-tikka', 'Fish Tikka',
      'Charcoal-skewered boneless fish cubes glazed with lemon juice, chaat masala, and smoked paprika.',
      1450, '/src/assets/images/prod_fish_tikka_1795534901837.jpg', FALSE, FALSE, 87, 'qty', 25,
      '[{"label":"6 Pieces","price":1450},{"label":"12 Pieces","price":2750}]'::jsonb),
    (v_cat_grilled, 'chicken-tikka', 'Chicken Tikka',
      'Classic bone-in quarter chicken marinated 24 hours in yogurt, kashmiri chili, and raw papaya.',
      580, '/src/assets/images/dish_chicken_tikka_1795534497160.jpg', TRUE, FALSE, 93, 'qty', 22,
      '[{"label":"Leg Piece","price":580},{"label":"Chest Piece","price":650}]'::jsonb),
    (v_cat_grilled, 'chicken-malai-tikka', 'Chicken Malai Tikka',
      'Melt-in-mouth chicken marinated in rich cream, cheddar, green cardamom, and mild white pepper.',
      680, '/src/assets/images/prod_chicken_malai_tikka_1795534902085.jpg', FALSE, FALSE, 89, 'qty', 22,
      '[{"label":"Leg Piece","price":680},{"label":"Chest Piece","price":750}]'::jsonb),
    (v_cat_grilled, 'chicken-boti', 'Chicken Boti',
      'Smoky boneless thigh skewers basted with clarified butter and served with mint chutney.',
      950, '/src/assets/images/dish_malai_boti_1795534498501.jpg', FALSE, FALSE, 91, 'qty', 20,
      '[{"label":"6 Pieces","price":950},{"label":"12 Pieces","price":1800}]'::jsonb),
    (v_cat_grilled, 'chicken-chomps', 'Chicken Chomps',
      'Crispy flame-charred chicken chops seasoned with crushed pomegranate seeds and roasted spices.',
      1150, '/src/assets/images/prod_chicken_chomps_1795534902959.jpg', FALSE, TRUE, 88, 'qty', 25,
      '[{"label":"6 Pieces","price":1150},{"label":"12 Pieces","price":2150}]'::jsonb),
    (v_cat_grilled, 'beef-chomps', 'Beef Chomps',
      'Prime rib beef chops marinated in Punjabi masala and slow-charred over glowing coals.',
      1550, '/src/assets/images/dish_chomps_1795534498720.jpg', FALSE, TRUE, 92, 'qty', 28,
      '[{"label":"4 Pieces","price":1550},{"label":"8 Pieces","price":2950}]'::jsonb),
    (v_cat_grilled, 'seekh-kabab', 'Seekh Kabab',
      'Hand-minced beef and lamb skewers infused with fresh cilantro, onions, and warm spices.',
      880, '/src/assets/images/dish_seekh_kabab_1795534496239.jpg', TRUE, FALSE, 94, 'qty', 18,
      '[{"label":"4 Seekhs","price":880},{"label":"8 Seekhs","price":1680}]'::jsonb),
    (v_cat_grilled, 'reshmi-kabab', 'Reshmi Kabab',
      'Silky minced chicken skewers blended with cashew paste, cream, and aromatic herbs.',
      920, '/src/assets/images/prod_reshmi_kabab_1795534904298.jpg', FALSE, FALSE, 88, 'qty', 18,
      '[{"label":"4 Seekhs","price":920},{"label":"8 Seekhs","price":1750}]'::jsonb),
    (v_cat_grilled, 'mixed-grill-platter', 'Mixed Grill Platter',
      'Sizzling platter of Seekh Kabab, Chicken Boti, Malai Tikka, Beef Chomps, and grilled tomatoes.',
      3250, '/src/assets/images/bbq_mixed_grill_1795440669776.jpg', TRUE, FALSE, 97, 'qty', 30,
      '[{"label":"Standard (2-3 Persons)","price":3250},{"label":"Grand (4-5 Persons)","price":5800}]'::jsonb),

    -- CATEGORY 3: TRADITIONAL PUNJABI FOOD
    (v_cat_punjabi, 'chicken-handi', 'Chicken Handi',
      'Boneless chicken slow-simmered in a traditional clay handi with butter, ginger, and creamy tomato gravy.',
      1550, '/src/assets/images/prod_chicken_handi_1795534961981.jpg', TRUE, FALSE, 93, 'karahi', 30,
      '[{"label":"Half","price":1550},{"label":"Full","price":2850}]'::jsonb),
    (v_cat_punjabi, 'mutton-handi', 'Mutton Handi',
      'Bone-in tender mutton cooked on low flame in hammered copper with yogurt and aromatic whole spices.',
      2450, '/src/assets/images/prod_mutton_handi_1795534962500.jpg', FALSE, FALSE, 91, 'karahi', 40,
      '[{"label":"Half","price":2450},{"label":"Full","price":4650}]'::jsonb),
    (v_cat_punjabi, 'beef-handi', 'Beef Handi',
      'Boneless beef cubes braised in rich caramelized onion and desi ghee masala.',
      1950, '/src/assets/images/prod_beef_handi_1795534963477.jpg', FALSE, FALSE, 85, 'karahi', 40,
      '[{"label":"Half","price":1950},{"label":"Full","price":3650}]'::jsonb),
    (v_cat_punjabi, 'chicken-achari', 'Chicken Achari',
      'Tangy Punjabi chicken infused with pickled mustard, fennel, fenugreek, and nigella seeds.',
      1450, '/src/assets/images/prod_chicken_achari_1795534963739.jpg', FALSE, FALSE, 86, 'karahi', 28,
      '[{"label":"Half","price":1450},{"label":"Full","price":2700}]'::jsonb),
    (v_cat_punjabi, 'daal-mash', 'Daal Mash',
      'Split white lentils tempered in sizzling desi ghee with garlic, cumin, and green chilies.',
      650, '/src/assets/images/dish_daal_tarka_1795534499833.jpg', FALSE, FALSE, 84, 'single', 20,
      '[{"label":"Standard Bowl","price":650}]'::jsonb),
    (v_cat_punjabi, 'daal-chana', 'Daal Chana',
      'Lahori-style Bengal gram lentils topped with aromatic butter tarka and fresh coriander.',
      600, '/src/assets/images/prod_daal_chana_1795535081081.jpg', FALSE, FALSE, 80, 'single', 20,
      '[{"label":"Standard Bowl","price":600}]'::jsonb),
    (v_cat_punjabi, 'chana-masala', 'Chana Masala',
      'Slow-cooked chickpeas in a spiced Lahori onion-tomato reduction.',
      650, '/src/assets/images/prod_chana_masala_1795535081276.jpg', FALSE, FALSE, 79, 'single', 18,
      '[{"label":"Standard Bowl","price":650}]'::jsonb),
    (v_cat_punjabi, 'palak-paneer', 'Palak Paneer',
      'Velvety farm-fresh spinach purée folded with house-made cottage cheese cubes and nutmeg.',
      850, '/src/assets/images/dish_palak_paneer_1795534566507.jpg', FALSE, FALSE, 83, 'single', 20,
      '[{"label":"Standard Bowl","price":850}]'::jsonb),
    (v_cat_punjabi, 'punjabi-kunna-gosht', 'Punjabi Kunna Gosht',
      'Chiniot-inspired slow-braised mutton shank in rich spiced marrow gravy.',
      2650, '/src/assets/images/prod_kunna_gosht_1795534963999.jpg', FALSE, FALSE, 90, 'karahi', 40,
      '[{"label":"Half","price":2650},{"label":"Full","price":4950}]'::jsonb),

    -- CATEGORY 4: NAAN AND BREAD
    (v_cat_naan, 'roghni-naan', 'Roghni Naan',
      'Golden tandoor-baked flatbread brushed with melted butter and toasted sesame seeds.',
      140, '/src/assets/images/dish_roghni_naan_1795534496428.jpg', TRUE, TRUE, 97, 'single', 10,
      '[{"label":"1 Piece","price":140}]'::jsonb),
    (v_cat_naan, 'garlic-naan', 'Garlic Naan',
      'Pillowy tandoori naan topped with roasted garlic, fresh cilantro, and ghee.',
      170, '/src/assets/images/dish_garlic_butter_naan_1795534495614.jpg', FALSE, FALSE, 93, 'single', 10,
      '[{"label":"1 Piece","price":170}]'::jsonb),
    (v_cat_naan, 'plain-naan', 'Plain Naan',
      'Soft leavened flour flatbread blistered in our charcoal clay tandoor.',
      90, '/src/assets/images/prod_plain_naan_1795535026105.jpg', FALSE, FALSE, 86, 'single', 10,
      '[{"label":"1 Piece","price":90}]'::jsonb),
    (v_cat_naan, 'butter-naan', 'Butter Naan',
      'Hand-stretched naan finished generously with pure cultured butter.',
      150, '/src/assets/images/prod_butter_naan_1795535026812.jpg', FALSE, FALSE, 84, 'single', 10,
      '[{"label":"1 Piece","price":150}]'::jsonb),
    (v_cat_naan, 'cheese-naan', 'Cheese Naan',
      'Stuffed with melted mozzarella, cheddar, and green herbs baked crisp.',
      380, '/src/assets/images/prod_cheese_naan_1795535028884.jpg', FALSE, FALSE, 85, 'single', 12,
      '[{"label":"1 Piece","price":380}]'::jsonb),
    (v_cat_naan, 'tandoori-roti', 'Tandoori Roti',
      'Whole-wheat flatbread slapped onto glowing clay tandoor walls.',
      60, '/src/assets/images/prod_tandoori_roti_1795535029097.jpg', FALSE, FALSE, 82, 'single', 8,
      '[{"label":"1 Piece","price":60}]'::jsonb),
    (v_cat_naan, 'chapati', 'Chapati',
      'Light home-style whole-wheat griddle roti.',
      50, '/src/assets/images/prod_chapati_1795535028734.jpg', FALSE, FALSE, 76, 'single', 8,
      '[{"label":"1 Piece","price":50}]'::jsonb),
    (v_cat_naan, 'kulcha', 'Kulcha',
      'Flaky layered Lahori kulcha topped with kalonji and sesame.',
      180, '/src/assets/images/prod_kulcha_1795535030035.jpg', FALSE, FALSE, 81, 'single', 10,
      '[{"label":"1 Piece","price":180}]'::jsonb),

    -- CATEGORY 5: SIDES AND EXTRAS
    (v_cat_sides, 'fresh-raita', 'Fresh Raita',
      'Chilled whipped yogurt folded with crisp cucumber, tomato, and roasted cumin.',
      180, '/src/assets/images/dish_fresh_raita_1795534494716.jpg', FALSE, TRUE, 91, 'single', 8,
      '[{"label":"Serving Bowl","price":180}]'::jsonb),
    (v_cat_sides, 'mint-raita', 'Mint Raita',
      'Cooling farm yogurt blended with garden mint, coriander, and black salt.',
      180, '/src/assets/images/dish_mint_raita_1795534496607.jpg', FALSE, FALSE, 89, 'single', 8,
      '[{"label":"Serving Bowl","price":180}]'::jsonb),
    (v_cat_sides, 'green-chutney', 'Green Chutney',
      'Stone-ground mint, green chili, tamarind, and garlic dipping chutney.',
      120, '/src/assets/images/dish_chutney_salad_1795534587108.jpg', FALSE, FALSE, 84, 'single', 5,
      '[{"label":"Cup","price":120}]'::jsonb),
    (v_cat_sides, 'fresh-kachumber-salad', 'Fresh Kachumber Salad',
      'Crisp seasonal cucumber, vine tomatoes, onions, and fresh lemon dressing.',
      220, '/src/assets/images/dish_kachumber_salad_1795534587920.jpg', FALSE, FALSE, 80, 'single', 8,
      '[{"label":"Plate","price":220}]'::jsonb),
    (v_cat_sides, 'fresh-onion-rings', 'Fresh Onion Rings',
      'Crisp pickled red onion rings tossed in sumac and lemon.',
      120, '/src/assets/images/prod_fresh_onion_rings_1795535029715.jpg', FALSE, FALSE, 74, 'single', 5,
      '[{"label":"Plate","price":120}]'::jsonb),
    (v_cat_sides, 'punjabi-achar-pickle', 'Punjabi Achar (Pickle)',
      'House-cured mango, lime, and green chili pickle in mustard oil.',
      140, '/src/assets/images/dish_punjabi_achar_1795534588959.jpg', FALSE, FALSE, 77, 'single', 5,
      '[{"label":"Portion","price":140}]'::jsonb),
    (v_cat_sides, 'masala-fries', 'Masala Fries',
      'Hand-cut golden potato fries dusted with house chaat masala.',
      350, '/src/assets/images/dish_masala_fries_1795534587480.jpg', FALSE, FALSE, 83, 'single', 12,
      '[{"label":"Regular Basket","price":350}]'::jsonb),

    -- CATEGORY 6: DRINKS
    (v_cat_drinks, 'fresh-lime', 'Fresh Lime',
      'Chilled sparkling or plain fresh squeezed limeade with black salt.',
      240, '/src/assets/images/prod_fresh_lime_1795535030787.jpg', FALSE, FALSE, 86, 'single', 6,
      '[{"label":"Tall Glass","price":240}]'::jsonb),
    (v_cat_drinks, 'mint-margarita', 'Mint Margarita',
      'Crushed garden mint blended with fresh lime, ice, and sparkling soda.',
      320, '/src/assets/images/dish_mint_margarita_1795534495687.jpg', TRUE, FALSE, 94, 'single', 8,
      '[{"label":"Tall Glass","price":320}]'::jsonb),
    (v_cat_drinks, 'soft-drinks', 'Soft Drinks',
      'Chilled carbonated beverages served with ice and lemon.',
      150, '/src/assets/images/dish_soft_drink_water_1795534588198.jpg', FALSE, FALSE, 82, 'qty', 5,
      '[{"label":"Can (330ml)","price":150},{"label":"1.5 Litre Bottle","price":320}]'::jsonb),
    (v_cat_drinks, 'classic-punjabi-lassi', 'Classic Punjabi Lassi',
      'Hand-churned farm yogurt topped with velvety malai cream.',
      340, '/src/assets/images/prod_classic_lassi_1795535079340.jpg', FALSE, FALSE, 90, 'single', 8,
      '[{"label":"Brass Glass","price":340}]'::jsonb),
    (v_cat_drinks, 'sweet-lassi', 'Sweet Lassi',
      'Rich sweet churned lassi garnished with crushed pistachios and rosewater.',
      360, '/src/assets/images/dish_punjabi_lassi_1795534495739.jpg', TRUE, FALSE, 95, 'single', 8,
      '[{"label":"Brass Glass","price":360}]'::jsonb),
    (v_cat_drinks, 'namkeen-lassi', 'Namkeen Lassi',
      'Refreshing salted Punjabi lassi infused with roasted cumin.',
      320, '/src/assets/images/prod_namkeen_lassi_1795534903264.jpg', FALSE, FALSE, 85, 'single', 8,
      '[{"label":"Brass Glass","price":320}]'::jsonb),
    (v_cat_drinks, 'mineral-water', 'Mineral Water',
      'Purified chilled bottled mineral water.',
      100, '/src/assets/images/prod_mineral_water_1795535080243.jpg', FALSE, FALSE, 75, 'qty', 5,
      '[{"label":"Small (500ml)","price":100},{"label":"Large (1.5L)","price":180}]'::jsonb),

    -- CATEGORY 7: SPECIAL COMBOS
    (v_cat_combos, 'chicken-karahi-family-deal', 'Chicken Karahi Family Deal',
      '1 Full Chicken Karahi, 4 Seekh Kabab, 4 Roghni Naan, Fresh Raita, Salad & 1.5L Soft Drink.',
      4350, '/src/assets/images/prod_karahi_family_deal_1795535082788.jpg', TRUE, FALSE, 96, 'single', 35,
      '[{"label":"Serves 4-5","price":4350}]'::jsonb),
    (v_cat_combos, 'bbq-family-platter', 'BBQ Family Platter',
      '8 Seekh Kabab, 2 Chicken Tikka, 6 Chicken Boti, 4 Beef Chomps, 5 Roghni Naan, Chutneys & Raita.',
      5400, '/src/assets/images/prod_bbq_family_platter_1795535083017.jpg', TRUE, FALSE, 95, 'single', 35,
      '[{"label":"Serves 5-6","price":5400}]'::jsonb),
    (v_cat_combos, 'punjabi-dinner-deal', 'Punjabi Dinner Deal',
      'Half Mutton Karahi, Half Chicken Handi, 4 Garlic Naan, Mint Raita & 2 Mint Margaritas.',
      4950, '/src/assets/images/mutton_handi_karahi_1795440669383.jpg', FALSE, FALSE, 91, 'single', 40,
      '[{"label":"Serves 4","price":4950}]'::jsonb),
    (v_cat_combos, 'friends-special-deal', 'Friends Special Deal',
      'Half Chicken Shinwari Karahi, 4 Seekh Kabab, 4 Roghni Naan, Fresh Raita & 1.5L Soft Drink.',
      3150, '/src/assets/images/prod_friends_deal_1795535082715.jpg', FALSE, FALSE, 89, 'single', 30,
      '[{"label":"Serves 3-4","price":3150}]'::jsonb),
    (v_cat_combos, 'lazat-grand-family-feast', 'Lazat Grand Family Feast',
      'Full Mutton Karahi, Mixed Grill Platter, Daal Mash, 8 Assorted Naans, 2 Raitas & 4 Sweet Lassis.',
      9800, '/src/assets/images/prod_grand_family_feast_1795535085016.jpg', FALSE, FALSE, 94, 'single', 45,
      '[{"label":"Serves 8-10","price":9800}]'::jsonb);

  INSERT INTO public.products (
    category_id, slug, name, description, price, image_url,
    is_available, is_featured, is_popular, popularity_score, portion_type, preparation_time
  )
  SELECT
    cat_id, slug, name, description, price, image_url,
    TRUE, is_featured, is_popular, popularity_score, portion_type, preparation_time
  FROM _seed_menu_items
  ON CONFLICT (slug) DO NOTHING;

  INSERT INTO public.product_variants (product_id, label, price, sort_order)
  SELECT
    p.id,
    v.elem->>'label',
    (v.elem->>'price')::INTEGER,
    v.ord::INTEGER
  FROM _seed_menu_items s
  JOIN public.products p ON p.slug = s.slug
  CROSS JOIN LATERAL jsonb_array_elements(s.variants) WITH ORDINALITY AS v(elem, ord)
  WHERE NOT EXISTS (
    SELECT 1 FROM public.product_variants pv WHERE pv.product_id = p.id
  );
END;
$$;
