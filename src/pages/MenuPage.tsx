import { ChevronLeft, ChevronRight, Heart, Minus, Plus, Search } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CategoryImageSlider } from '../components/CategoryImageSlider';
import { DishImage } from '../components/DishImage';
import { ProductModal } from '../components/ProductModal';
import { useStore } from '../context/StoreContext';
import { formatPKR } from '../lib/api';
import type { Product } from '../types';

type DietaryFilter = 'all' | 'popular' | 'featured' | 'veg' | 'non_veg' | 'spicy';

const DIETARY_FILTERS: { id: DietaryFilter; label: string }[] = [
  { id: 'all', label: 'All Options' },
  { id: 'popular', label: 'Most Popular' },
  { id: 'featured', label: "Chef's Selection" },
  { id: 'veg', label: 'Vegetarian' },
  { id: 'non_veg', label: 'Non-Vegetarian' },
  { id: 'spicy', label: 'Spicy Favorites' },
];

export function MenuPage() {
  const { categories, products, loadingStore, addToCart, isFavorite, toggleFavorite } =
    useStore();
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedCategory = searchParams.get('category') || 'all';
  const [dietaryFilter, setDietaryFilter] = useState<DietaryFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'popular' | 'price_asc' | 'price_desc'>('popular');
  const [modalProduct, setModalProduct] = useState<Product | null>(null);
  const [selectedVariants, setSelectedVariants] = useState<Record<number, number>>({});
  const [quantities, setQuantities] = useState<Record<number, number>>({});
  const catScrollRef = useRef<HTMLDivElement | null>(null);

  const setSelectedCategory = (slug: string) => {
    const next = new URLSearchParams(searchParams);
    if (slug === 'all') next.delete('category');
    else next.set('category', slug);
    setSearchParams(next, { replace: true });
  };

  const scrollCategories = (dir: 'left' | 'right') => {
    if (!catScrollRef.current) return;
    const offset = dir === 'left' ? -280 : 280;
    catScrollRef.current.scrollBy({ left: offset, behavior: 'smooth' });
  };

  const orderedCategories = useMemo(
    () =>
      [...categories]
        .filter((c) => c.is_active !== false)
        .sort((a, b) => (a.display_order ?? 0) - (b.display_order ?? 0)),
    [categories]
  );

  const selectedCategoryObj = useMemo(
    () => orderedCategories.find((c) => c.slug === selectedCategory) || null,
    [orderedCategories, selectedCategory]
  );

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = products.filter((p) => {
      const catMatch = selectedCategory === 'all' || p.category_slug === selectedCategory;
      const searchMatch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        (p.category_name || '').toLowerCase().includes(q);
      let dietaryMatch = true;
      if (dietaryFilter === 'popular') dietaryMatch = Boolean(p.is_popular);
      else if (dietaryFilter === 'featured') dietaryMatch = Boolean(p.is_featured);
      else if (dietaryFilter === 'veg') dietaryMatch = Boolean(p.is_vegetarian);
      else if (dietaryFilter === 'non_veg') dietaryMatch = p.is_vegetarian === false;
      else if (dietaryFilter === 'spicy') {
        dietaryMatch = p.spice_level === 'spicy' || p.spice_level === 'extra_spicy';
      }
      return catMatch && searchMatch && dietaryMatch;
    });

    const getEffectivePrice = (p: Product) =>
      p.variants[0]?.price ??
      (p.discount_price && p.discount_price < p.price ? p.discount_price : p.price);

    if (sortBy === 'price_asc') {
      return [...list].sort((a, b) => getEffectivePrice(a) - getEffectivePrice(b));
    }
    if (sortBy === 'price_desc') {
      return [...list].sort((a, b) => getEffectivePrice(b) - getEffectivePrice(a));
    }
    return [...list].sort((a, b) => b.popularity_score - a.popularity_score);
  }, [products, selectedCategory, searchQuery, sortBy, dietaryFilter]);

  const showGroupedByCategory =
    selectedCategory === 'all' &&
    dietaryFilter === 'all' &&
    !searchQuery.trim() &&
    sortBy === 'popular';

  const renderProductCard = (product: Product) => {
    const variants = product.variants || [];
    const selectedVariantId = selectedVariants[product.id] ?? variants[0]?.id;
    const activeVariant =
      variants.length > 0
        ? variants.find((v) => v.id === selectedVariantId) || variants[0]
        : null;
    const displayPrice = activeVariant
      ? activeVariant.price
      : product.discount_price || product.price;
    const qty = quantities[product.id] ?? 1;
    const favorited = isFavorite(product.id);
    const outOfStock =
      !product.is_available ||
      (product.track_inventory && typeof product.stock_quantity === 'number' && product.stock_quantity <= 0);
    const lowStock =
      !outOfStock &&
      product.track_inventory &&
      typeof product.stock_quantity === 'number' &&
      product.stock_quantity <= (product.low_stock_threshold ?? 8);

    return (
      <article
        key={product.id}
        className={`rounded-xl bg-white dark:bg-[#171717] border border-[#E5DEC9] dark:border-white/10 overflow-hidden flex flex-col transition-all shadow-sm dark:shadow-none ${
          !outOfStock ? 'hover:border-[#9A6B16] dark:hover:border-[#D4A64A]/50' : 'opacity-70'
        }`}
      >
        <div className="relative aspect-[4/3] overflow-hidden bg-[#F2ECE1] dark:bg-[#0B0B0B]">
          <div
            onClick={() => setModalProduct(product)}
            className="cursor-pointer w-full h-full"
          >
            <DishImage
              src={product.image_url}
              alt={product.name}
              className="w-full h-full object-cover hover:scale-105 transition-transform duration-300"
            />
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              toggleFavorite(product.id);
            }}
            aria-label={favorited ? `Remove ${product.name} from favorites` : `Save ${product.name}`}
            className={`absolute top-3 right-3 w-8 h-8 rounded-full border flex items-center justify-center transition-colors ${
              favorited
                ? 'bg-[#B5121B] border-[#B5121B] text-white'
                : 'bg-black/60 border-white/20 text-white hover:border-[#D4A64A]'
            }`}
          >
            <Heart className={`w-3.5 h-3.5 ${favorited ? 'fill-current' : ''}`} />
          </button>
        </div>

        <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
          <div>
            <div className="flex items-center justify-between text-xs text-[#73675B] dark:text-[#E7DCCB]/60 mb-1.5">
              <span>
                {product.category_name}
                {product.is_vegetarian ? ' · Veg' : ''}
              </span>
              <span
                className={
                  outOfStock
                    ? 'text-[#B5121B] font-medium'
                    : lowStock
                    ? 'text-[#B5121B] dark:text-[#D4A64A] font-medium'
                    : 'text-[#9A6B16] dark:text-[#D4A64A] font-medium'
                }
              >
                {outOfStock
                  ? 'Sold Out'
                  : lowStock
                  ? `Only ${product.stock_quantity} left`
                  : 'Available'}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setModalProduct(product)}
              className="text-left font-display text-xl font-semibold text-[#181411] dark:text-white hover:text-[#9A6B16] dark:hover:text-[#D4A64A] transition-colors"
            >
              {product.name}
            </button>

            <p className="text-sm text-[#5C5147] dark:text-[#E7DCCB]/75 mt-2 line-clamp-2 leading-relaxed">
              {product.description}
            </p>
          </div>

          <div className="space-y-3 pt-3 border-t border-[#E5DEC9] dark:border-white/10">
            {variants.length > 1 && (
              <div className="flex flex-wrap gap-1.5">
                {variants.map((v) => {
                  const active = activeVariant?.id === v.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() =>
                        setSelectedVariants((prev) => ({ ...prev, [product.id]: v.id }))
                      }
                      className={`px-2.5 py-1 rounded text-xs font-medium border transition-colors ${
                        active
                          ? 'bg-[#B5121B]/10 dark:bg-[#710D16]/40 border-[#9A6B16] dark:border-[#D4A64A] text-[#181411] dark:text-white'
                          : 'bg-[#FAF7F2] dark:bg-[#0B0B0B] border-[#E5DEC9] dark:border-white/10 text-[#5C5147] dark:text-[#E7DCCB]/75 hover:border-[#9A6B16]/50 dark:hover:border-white/30'
                      }`}
                    >
                      {v.label}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="flex items-center justify-between gap-3">
              <span className="text-base font-mono font-semibold text-[#9A6B16] dark:text-[#D4A64A] tabular-nums">
                {formatPKR(displayPrice)}
              </span>

              <div className="flex items-center gap-2">
                <div className="inline-flex items-center rounded-lg bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/10">
                  <button
                    type="button"
                    aria-label="Decrease quantity"
                    onClick={() =>
                      setQuantities((prev) => ({
                        ...prev,
                        [product.id]: Math.max(1, (prev[product.id] ?? 1) - 1),
                      }))
                    }
                    className="w-7 h-8 flex items-center justify-center text-[#5C5147] dark:text-[#E7DCCB]"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <span className="w-6 text-center text-xs font-mono tabular-nums text-[#181411] dark:text-white">
                    {qty}
                  </span>
                  <button
                    type="button"
                    aria-label="Increase quantity"
                    onClick={() =>
                      setQuantities((prev) => ({
                        ...prev,
                        [product.id]: Math.min(20, (prev[product.id] ?? 1) + 1),
                      }))
                    }
                    className="w-7 h-8 flex items-center justify-center text-[#5C5147] dark:text-[#E7DCCB]"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                </div>

                <button
                  type="button"
                  disabled={outOfStock}
                  onClick={() => {
                    addToCart(product, activeVariant, qty);
                    setQuantities((prev) => ({ ...prev, [product.id]: 1 }));
                  }}
                  className="px-3.5 py-2 rounded-lg bg-[#B5121B] hover:bg-[#710D16] disabled:bg-black/10 dark:disabled:bg-white/10 disabled:text-black/40 dark:disabled:text-white/40 text-white text-xs font-semibold transition-colors whitespace-nowrap"
                >
                  {outOfStock ? 'Unavailable' : 'Add to Cart'}
                </button>
              </div>
            </div>
          </div>
        </div>
      </article>
    );
  };

  return (
    <div className="min-h-screen bg-[#FAF7F2] dark:bg-[#0B0B0B] py-12 transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-10">
        {/* Header */}
        <div className="space-y-3 border-b border-[#E5DEC9] dark:border-white/10 pb-8">
          <p className="text-xs font-medium tracking-widest text-[#9A6B16] dark:text-[#D4A64A] uppercase">
            Prepared Fresh to Order
          </p>
          <h1 className="font-display text-3xl sm:text-5xl font-bold text-[#181411] dark:text-white">
            Our Menu
          </h1>
          <p className="text-sm sm:text-base text-[#5C5147] dark:text-[#E7DCCB]/80 max-w-2xl">
            From iron-wok karahis and charcoal-grilled skewers to hand-stretched tandoori naan and churned lassi. Click any dish to customize spice, add-ons, or special notes.
          </p>
        </div>

        {/* Sticky Horizontal Category Navigation & Search Controls */}
        <div className="space-y-4">
          <div className="flex flex-col md:flex-row gap-4 justify-between">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-[#73675B] dark:text-[#E7DCCB]/50 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search karahi, tikka, naan, lassi..."
                className="w-full pl-10 pr-4 py-2.5 rounded-lg bg-white dark:bg-[#171717] border border-[#E5DEC9] dark:border-white/10 text-sm text-[#181411] dark:text-white placeholder:text-[#73675B]/70 dark:placeholder:text-[#E7DCCB]/40 focus:outline-none focus:border-[#9A6B16] dark:focus:border-[#D4A64A]"
              />
            </div>

            <div className="flex items-center gap-3">
              <label
                htmlFor="sort-select"
                className="text-xs text-[#5C5147] dark:text-[#E7DCCB]/70 whitespace-nowrap"
              >
                Sort by:
              </label>
              <select
                id="sort-select"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as 'popular' | 'price_asc' | 'price_desc')}
                className="px-3.5 py-2.5 rounded-lg bg-white dark:bg-[#171717] border border-[#E5DEC9] dark:border-white/10 text-sm text-[#181411] dark:text-white focus:outline-none focus:border-[#9A6B16] dark:focus:border-[#D4A64A]"
              >
                <option value="popular">Popularity</option>
                <option value="price_asc">Price: Low to High</option>
                <option value="price_desc">Price: High to Low</option>
              </select>
            </div>
          </div>

          {/* Horizontal Scrollable Category Navigation with Arrows */}
          <div className="sticky top-16 z-30 -mx-4 sm:mx-0 px-4 sm:px-0 py-3 bg-[#FAF7F2]/95 dark:bg-[#0B0B0B]/95 backdrop-blur-md border-y sm:border-y-0 border-[#E5DEC9] dark:border-white/10">
            <div className="relative flex items-center gap-2">
              <button
                type="button"
                onClick={() => scrollCategories('left')}
                aria-label="Scroll categories left"
                className="hidden sm:inline-flex w-9 h-9 rounded-lg bg-white dark:bg-[#171717] border border-[#E5DEC9] dark:border-white/10 items-center justify-center text-[#5C5147] dark:text-[#E7DCCB] hover:border-[#9A6B16] dark:hover:border-[#D4A64A] shrink-0"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <div
                ref={catScrollRef}
                className="flex items-center gap-2 overflow-x-auto no-scrollbar scroll-smooth flex-1 py-0.5"
              >
                <button
                  type="button"
                  onClick={() => setSelectedCategory('all')}
                  className={`px-4 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                    selectedCategory === 'all'
                      ? 'bg-[#B5121B] text-white'
                      : 'bg-white dark:bg-[#171717] border border-[#E5DEC9] dark:border-white/10 text-[#5C5147] dark:text-[#E7DCCB]/80 hover:text-[#181411] dark:hover:text-white'
                  }`}
                >
                  All Dishes
                </button>
                {orderedCategories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCategory(cat.slug)}
                    className={`px-4 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                      selectedCategory === cat.slug
                        ? 'bg-[#B5121B] text-white'
                        : 'bg-white dark:bg-[#171717] border border-[#E5DEC9] dark:border-white/10 text-[#5C5147] dark:text-[#E7DCCB]/80 hover:text-[#181411] dark:hover:text-white'
                    }`}
                  >
                    {cat.name}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => scrollCategories('right')}
                aria-label="Scroll categories right"
                className="hidden sm:inline-flex w-9 h-9 rounded-lg bg-white dark:bg-[#171717] border border-[#E5DEC9] dark:border-white/10 items-center justify-center text-[#5C5147] dark:text-[#E7DCCB] hover:border-[#9A6B16] dark:hover:border-[#D4A64A] shrink-0"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Dietary & Taste Filters */}
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
            {DIETARY_FILTERS.map((df) => {
              const active = dietaryFilter === df.id;
              return (
                <button
                  key={df.id}
                  type="button"
                  onClick={() => setDietaryFilter(df.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 border transition-colors ${
                    active
                      ? 'bg-[#9A6B16]/15 dark:bg-[#D4A64A]/20 border-[#9A6B16] dark:border-[#D4A64A] text-[#9A6B16] dark:text-[#D4A64A]'
                      : 'bg-transparent border-[#E5DEC9] dark:border-white/10 text-[#73675B] dark:text-[#E7DCCB]/70 hover:text-[#181411] dark:hover:text-white'
                  }`}
                >
                  {df.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Product Grid */}
        {loadingStore ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="h-96 rounded-xl bg-white dark:bg-[#171717] border border-[#E5DEC9] dark:border-white/10 animate-pulse"
              />
            ))}
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="rounded-2xl bg-white dark:bg-[#171717] border border-[#E5DEC9] dark:border-white/10 p-12 text-center space-y-3">
            <p className="font-display text-xl text-[#181411] dark:text-white">
              No dishes match your filter
            </p>
            <p className="text-sm text-[#5C5147] dark:text-[#E7DCCB]/70">
              Try clearing your search query or switching to All Dishes.
            </p>
            <button
              type="button"
              onClick={() => {
                setSelectedCategory('all');
                setDietaryFilter('all');
                setSearchQuery('');
              }}
              className="px-5 py-2.5 rounded-lg bg-[#B5121B] text-white text-xs font-semibold"
            >
              Reset Filters
            </button>
          </div>
        ) : showGroupedByCategory ? (
          <div className="space-y-14">
            {orderedCategories.map((cat) => {
              const catProducts = filteredProducts.filter((p) => p.category_slug === cat.slug);
              const hasCustomSlides =
                (cat.slider_images && cat.slider_images.length > 0) || Boolean(cat.image_url);
              if (catProducts.length === 0 && !hasCustomSlides) return null;

              return (
                <section
                  key={cat.id}
                  className="space-y-6 pt-2 border-t border-[#E5DEC9] dark:border-white/10 first:border-t-0 first:pt-0"
                >
                  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
                    <div>
                      <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#181411] dark:text-white">
                        {cat.name}
                      </h2>
                      {cat.description && (
                        <p className="text-xs sm:text-sm text-[#5C5147] dark:text-[#E7DCCB]/70 mt-1">
                          {cat.description}
                        </p>
                      )}
                    </div>
                    <span className="font-mono text-xs text-[#9A6B16] dark:text-[#D4A64A] tabular-nums">
                      {catProducts.length} {catProducts.length === 1 ? 'Dish' : 'Dishes'}
                    </span>
                  </div>

                  <CategoryImageSlider
                    category={cat}
                    products={catProducts}
                    onSelectProduct={setModalProduct}
                  />

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
                    {catProducts.map(renderProductCard)}
                  </div>
                </section>
              );
            })}
          </div>
        ) : (
          <div className="space-y-8">
            {selectedCategoryObj && (
              <CategoryImageSlider
                category={selectedCategoryObj}
                products={products.filter((p) => p.category_slug === selectedCategoryObj.slug)}
                onSelectProduct={setModalProduct}
              />
            )}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
              {filteredProducts.map(renderProductCard)}
            </div>
          </div>
        )}
      </div>

      <ProductModal product={modalProduct} onClose={() => setModalProduct(null)} />
    </div>
  );
}
