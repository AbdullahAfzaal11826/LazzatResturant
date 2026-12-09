import { ArrowRight, Clock, Heart, MapPin, Phone, Star } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { DishImage } from '../components/DishImage';
import { ProductModal } from '../components/ProductModal';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import { apiFetch, formatPKR } from '../lib/api';
import type { GalleryImage, Product, Review } from '../types';

const HERO_IMG = '/src/assets/images/hero_punjabi_karahi_1795440669704.jpg';
const INTERIOR_IMG = '/src/assets/images/restaurant_interior_dining_1795440669516.jpg';

const WHY_LAZAT = [
  {
    num: '01',
    title: 'Fresh Daily Ingredients',
    body: 'Farm-fresh chicken, local goat mutton, prime beef cuts, and hand-sorted whole spices prepared fresh every morning.',
  },
  {
    num: '02',
    title: 'Authentic Punjabi Recipes',
    body: 'Time-honoured culinary techniques rooted in the kitchens of Punjab — bold, balanced, and deeply aromatic.',
  },
  {
    num: '03',
    title: 'Iron Karahi & Live Coal',
    body: 'Every karahi is seared to order in seasoned iron woks while tikkas and kababs roast over glowing charcoal embers.',
  },
  {
    num: '04',
    title: 'Uncompromising Hygiene',
    body: 'Clean open-kitchen standards, zero artificial flavour enhancers, and pure clarified butter finishing.',
  },
  {
    num: '05',
    title: 'Family-Friendly Dining',
    body: 'Spacious velvet booths and warm brass-lit dining rooms designed for memorable family gatherings.',
  },
  {
    num: '06',
    title: 'Warm Punjabi Hospitality',
    body: 'Generous portions, attentive service, and care in every detail from our tandoor to your table.',
  },
];

export function HomePage() {
  const {
    categories,
    products,
    settings,
    addToCart,
    isFavorite,
    toggleFavorite,
    supabaseConfigured,
    schemaReady,
    loadingStore,
  } = useStore();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [galleryHighlights, setGalleryHighlights] = useState<GalleryImage[]>([]);

  useEffect(() => {
    if (loadingStore) return;
    if (!supabaseConfigured || !schemaReady) {
      setReviews([]);
      setGalleryHighlights([]);
      return;
    }
    apiFetch<Review[]>('/api/reviews')
      .then((data) => setReviews(Array.isArray(data) ? data : []))
      .catch(() => setReviews([]));
    apiFetch<GalleryImage[]>('/api/gallery')
      .then((data) => setGalleryHighlights(Array.isArray(data) ? data.slice(0, 4) : []))
      .catch(() => setGalleryHighlights([]));
  }, [loadingStore, supabaseConfigured, schemaReady]);

  const safeReviews = Array.isArray(reviews) ? reviews : [];
  const orderedCategories = useMemo(
    () =>
      [...(Array.isArray(categories) ? categories : [])]
        .filter((c) => c.is_active !== false)
        .sort((a, b) => (a.display_order ?? 0) - (b.display_order ?? 0))
        .slice(0, 7),
    [categories]
  );

  const safeProducts = useMemo(
    () => (Array.isArray(products) ? products : []),
    [products]
  );
  const specialties = safeProducts.filter((p) => p.is_featured).slice(0, 8);
  const popularDishes = safeProducts.filter((p) => p.is_popular).slice(0, 6);

  const getCardPrice = (dish: Product) =>
    dish.variants[0]?.price ??
    (dish.discount_price && dish.discount_price < dish.price
      ? dish.discount_price
      : dish.price);

  return (
    <div className="bg-[#FAF7F2] dark:bg-[#0B0B0B] transition-colors">
      {/* 1. Hero Section (Dark culinary imagery canvas preserves legible cream/gold ink in both themes) */}
      <section className="relative min-h-[80vh] flex items-center border-b border-[#E5DEC9] dark:border-white/10 overflow-hidden bg-[#0B0B0B]">
        <img
          src={HERO_IMG}
          alt="Sizzling Pakistani Chicken Karahi with Roghni Naan at Lazat Restaurant"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#0B0B0B]/95 via-[#0B0B0B]/80 to-[#0B0B0B]/35" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0B0B0B]/90 via-transparent to-[#0B0B0B]/40" />

        <div className="relative z-10 max-w-7xl mx-auto w-full px-4 sm:px-6 py-20">
          <div className="max-w-2xl space-y-6">
            <p className="text-xs sm:text-sm font-medium tracking-[0.2em] text-[#D4A64A] uppercase">
              {settings?.tagline || 'Lazat — Har Niwal Mein Asli Punjabi Zaika'}
            </p>
            <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-bold text-white leading-[1.08] text-balance">
              THE REAL TASTE OF PUNJAB
            </h1>
            <p className="text-base sm:text-lg text-[#E7DCCB]/90 leading-relaxed max-w-xl">
              From sizzling iron-wok karahi to live charcoal grills and hand-stretched tandoori naan, experience authentic Pakistani hospitality crafted fresh to order.
            </p>

            <div className="flex flex-wrap items-center gap-3.5 pt-2">
              <Link
                to="/menu"
                className="px-6 py-3.5 rounded-lg bg-[#B5121B] hover:bg-[#710D16] text-white text-sm font-semibold transition-colors inline-flex items-center gap-2 whitespace-nowrap"
              >
                Explore Our Menu
                <ArrowRight className="w-4 h-4" />
              </Link>
              <button
                type="button"
                onClick={() => navigate('/menu')}
                className="px-6 py-3.5 rounded-lg bg-[#D4A64A] hover:bg-[#c19338] text-[#0B0B0B] text-sm font-semibold transition-colors whitespace-nowrap"
              >
                Order Now
              </button>
              <Link
                to="/reservations"
                className="px-6 py-3.5 rounded-lg bg-[#171717]/90 hover:bg-[#171717] border border-white/20 hover:border-[#D4A64A] text-white text-sm font-semibold transition-colors whitespace-nowrap"
              >
                Book a Table
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Quick Category Strip */}
      {orderedCategories.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 py-12 border-b border-[#E5DEC9] dark:border-white/10">
          <div className="flex items-center justify-between gap-4 mb-6">
            <div>
              <p className="text-xs font-medium tracking-widest text-[#9A6B16] dark:text-[#D4A64A] uppercase">
                Explore by Craft
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#181411] dark:text-white mt-1">
                Our Culinary Categories
              </h2>
            </div>
            <Link
              to="/menu"
              className="text-sm font-medium text-[#9A6B16] dark:text-[#D4A64A] hover:text-[#181411] dark:hover:text-white inline-flex items-center gap-1.5"
            >
              Full Menu <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
          <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
            {orderedCategories.map((cat) => (
              <Link
                key={cat.id}
                to={`/menu?category=${encodeURIComponent(cat.slug)}`}
                className="group min-w-[175px] px-4 py-3.5 rounded-xl bg-white dark:bg-[#171717] border border-[#E5DEC9] dark:border-white/10 hover:border-[#9A6B16] dark:hover:border-[#D4A64A]/60 transition-colors shrink-0"
              >
                <p className="font-display text-base font-semibold text-[#181411] dark:text-white group-hover:text-[#9A6B16] dark:group-hover:text-[#D4A64A] transition-colors">
                  {cat.name}
                </p>
                <p className="text-xs text-[#73675B] dark:text-[#E7DCCB]/60 mt-1 line-clamp-1">
                  {cat.description || 'Explore dishes'}
                </p>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* 3. Our Specialties */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-20 border-b border-[#E5DEC9] dark:border-white/10">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
          <div>
            <p className="text-xs font-medium tracking-widest text-[#9A6B16] dark:text-[#D4A64A] uppercase mb-2">
              Signature Kitchen Selection
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#181411] dark:text-white">
              Our Specialties
            </h2>
          </div>
          <Link
            to="/menu"
            className="text-sm font-medium text-[#9A6B16] dark:text-[#D4A64A] hover:text-[#181411] dark:hover:text-white inline-flex items-center gap-1.5 transition-colors"
          >
            View Complete Menu <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {specialties.map((dish) => {
            const favorited = isFavorite(dish.id);
            return (
              <div
                key={dish.id}
                onClick={() => setSelectedProduct(dish)}
                className="group cursor-pointer rounded-xl bg-white dark:bg-[#171717] border border-[#E5DEC9] dark:border-white/10 hover:border-[#9A6B16] dark:hover:border-[#D4A64A]/50 overflow-hidden transition-all duration-200 hover:-translate-y-0.5 shadow-sm dark:shadow-none"
              >
                <div className="relative aspect-[4/3] overflow-hidden bg-[#F2ECE1] dark:bg-[#0B0B0B]">
                  <DishImage
                    src={dish.image_url}
                    alt={dish.name}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleFavorite(dish.id);
                    }}
                    aria-label={favorited ? `Remove ${dish.name} from favorites` : `Save ${dish.name}`}
                    className={`absolute top-3 right-3 w-8 h-8 rounded-full border flex items-center justify-center transition-colors ${
                      favorited
                        ? 'bg-[#B5121B] border-[#B5121B] text-white'
                        : 'bg-black/60 border-white/20 text-white hover:border-[#D4A64A]'
                    }`}
                  >
                    <Heart className={`w-3.5 h-3.5 ${favorited ? 'fill-current' : ''}`} />
                  </button>
                </div>
                <div className="p-4 space-y-2">
                  <p className="text-[11px] font-medium text-[#73675B] dark:text-[#E7DCCB]/60 uppercase tracking-wider">
                    {dish.category_name}
                  </p>
                  <h3 className="font-display text-lg font-semibold text-[#181411] dark:text-white group-hover:text-[#9A6B16] dark:group-hover:text-[#D4A64A] transition-colors">
                    {dish.name}
                  </h3>
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-sm font-mono font-semibold text-[#9A6B16] dark:text-[#D4A64A] tabular-nums">
                      {formatPKR(getCardPrice(dish))}
                    </span>
                    <button
                      type="button"
                      disabled={!dish.is_available}
                      onClick={(e) => {
                        e.stopPropagation();
                        addToCart(dish, dish.variants[0] || null, 1);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#B5121B] hover:bg-[#710D16] disabled:bg-black/10 dark:disabled:bg-white/10 disabled:text-black/40 dark:disabled:text-white/40 text-white text-xs font-semibold transition-colors"
                    >
                      {dish.is_available ? 'Add' : 'Unavailable'}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 4. Why Choose Lazat? */}
      <section className="bg-[#F2ECE1]/60 dark:bg-[#171717]/40 border-b border-[#E5DEC9] dark:border-white/10 py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="max-w-2xl mb-12">
            <p className="text-xs font-medium tracking-widest text-[#9A6B16] dark:text-[#D4A64A] uppercase mb-2">
              Heritage & Standards
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#181411] dark:text-white text-balance">
              Why Choose Lazat?
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-10">
            {WHY_LAZAT.map((item) => (
              <div key={item.num} className="pt-5 border-t border-[#E5DEC9] dark:border-white/15 space-y-2">
                <span className="font-mono text-xs text-[#9A6B16] dark:text-[#D4A64A] tabular-nums">
                  {item.num}.
                </span>
                <h3 className="font-display text-xl font-semibold text-[#181411] dark:text-white">
                  {item.title}
                </h3>
                <p className="text-sm text-[#5C5147] dark:text-[#E7DCCB]/75 leading-relaxed">
                  {item.body}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 5. Popular Dishes */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-20 border-b border-[#E5DEC9] dark:border-white/10">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
          <div>
            <p className="text-xs font-medium tracking-widest text-[#9A6B16] dark:text-[#D4A64A] uppercase mb-2">
              Guest Favourites
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#181411] dark:text-white">
              Popular Dishes
            </h2>
          </div>
          <Link
            to="/menu"
            className="text-sm font-medium text-[#9A6B16] dark:text-[#D4A64A] hover:text-[#181411] dark:hover:text-white inline-flex items-center gap-1.5"
          >
            Browse All Categories <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
          {popularDishes.map((dish) => {
            const favorited = isFavorite(dish.id);
            return (
              <article
                key={dish.id}
                onClick={() => setSelectedProduct(dish)}
                className="group cursor-pointer rounded-xl bg-white dark:bg-[#171717] border border-[#E5DEC9] dark:border-white/10 hover:border-[#9A6B16] dark:hover:border-[#D4A64A]/50 overflow-hidden flex flex-col transition-all duration-200 hover:-translate-y-0.5 shadow-sm dark:shadow-none"
              >
                <div className="relative aspect-[4/3] overflow-hidden bg-[#F2ECE1] dark:bg-[#0B0B0B]">
                  <DishImage
                    src={dish.image_url}
                    alt={dish.name}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleFavorite(dish.id);
                    }}
                    aria-label={favorited ? `Remove ${dish.name} from favorites` : `Save ${dish.name}`}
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
                      <span>{dish.category_name}</span>
                      <span>{dish.variants[0]?.label || 'Standard'}</span>
                    </div>
                    <h3 className="font-display text-xl font-semibold text-[#181411] dark:text-white">
                      {dish.name}
                    </h3>
                    <p className="text-sm text-[#5C5147] dark:text-[#E7DCCB]/75 mt-2 line-clamp-2 leading-relaxed">
                      {dish.description}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-[#E5DEC9] dark:border-white/10 flex items-center justify-between">
                    <span className="text-base font-mono font-semibold text-[#9A6B16] dark:text-[#D4A64A] tabular-nums">
                      {formatPKR(getCardPrice(dish))}
                    </span>
                    <button
                      type="button"
                      disabled={!dish.is_available}
                      onClick={(e) => {
                        e.stopPropagation();
                        addToCart(dish, dish.variants[0] || null, 1);
                      }}
                      className="px-4 py-2 rounded-lg bg-[#B5121B] hover:bg-[#710D16] disabled:bg-black/10 dark:disabled:bg-white/10 disabled:text-black/40 dark:disabled:text-white/40 text-white text-xs font-semibold transition-colors"
                    >
                      {dish.is_available ? 'Add to Cart' : 'Unavailable'}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* 6. Restaurant Experience & Story */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-20 border-b border-[#E5DEC9] dark:border-white/10">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-10 items-stretch">
          <div className="rounded-2xl overflow-hidden border border-[#E5DEC9] dark:border-white/10 min-h-[340px]">
            <DishImage
              src={INTERIOR_IMG}
              alt="Lazat Restaurant interior dining room with warm brass lanterns and family booths"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="flex flex-col justify-center space-y-6 lg:pl-6">
            <p className="text-xs font-medium tracking-widest text-[#9A6B16] dark:text-[#D4A64A] uppercase">
              Dining & Hospitality
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#181411] dark:text-white text-balance">
              An Evening Built Around Family & Shared Plates
            </h2>
            <p className="text-base text-[#5C5147] dark:text-[#E7DCCB]/80 leading-relaxed">
              Our dining room pairs deep charcoal stone, warm brass lanterns, and comfortable family booths with the lively aroma of fresh tandoori bread and sizzling karahi arriving straight from the kitchen.
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <Link
                to="/reservations"
                className="px-6 py-3 rounded-lg bg-[#B5121B] hover:bg-[#710D16] text-white text-sm font-semibold transition-colors"
              >
                Reserve a Table
              </Link>
              <Link
                to="/about"
                className="px-6 py-3 rounded-lg bg-white dark:bg-[#171717] border border-[#E5DEC9] dark:border-white/15 hover:border-[#9A6B16] dark:hover:border-[#D4A64A] text-[#181411] dark:text-[#E7DCCB] text-sm font-semibold transition-colors"
              >
                Read Our Story
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 7. Culinary Gallery Preview */}
      {galleryHighlights.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 py-20 border-b border-[#E5DEC9] dark:border-white/10">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
            <div>
              <p className="text-xs font-medium tracking-widest text-[#9A6B16] dark:text-[#D4A64A] uppercase mb-2">
                From Kitchen & Dining Room
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#181411] dark:text-white">
                Visual Tasting Gallery
              </h2>
            </div>
            <Link
              to="/gallery"
              className="text-sm font-medium text-[#9A6B16] dark:text-[#D4A64A] hover:text-[#181411] dark:hover:text-white inline-flex items-center gap-1.5"
            >
              Open Full Gallery <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {galleryHighlights.map((img) => (
              <Link
                key={img.id}
                to="/gallery"
                className="group rounded-xl overflow-hidden bg-white dark:bg-[#171717] border border-[#E5DEC9] dark:border-white/10 hover:border-[#9A6B16] dark:hover:border-[#D4A64A]/50 transition-colors"
              >
                <div className="aspect-[4/3] overflow-hidden bg-[#F2ECE1] dark:bg-[#0B0B0B]">
                  <DishImage
                    src={img.image_url}
                    alt={img.title}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                </div>
                <div className="p-3.5">
                  <p className="text-[11px] text-[#9A6B16] dark:text-[#D4A64A] uppercase tracking-wider">
                    {img.category}
                  </p>
                  <p className="font-display text-base font-semibold text-[#181411] dark:text-white truncate mt-0.5">
                    {img.title}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* 8. Customer Reviews (Genuine Database Reviews Only) */}
      <section className="bg-[#F2ECE1]/60 dark:bg-[#171717]/40 border-b border-[#E5DEC9] dark:border-white/10 py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
            <div>
              <p className="text-xs font-medium tracking-widest text-[#9A6B16] dark:text-[#D4A64A] uppercase mb-2">
                Verified Guest Voices
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#181411] dark:text-white">
                Customer Reviews
              </h2>
            </div>
            <Link
              to={user ? '/account' : '/login'}
              className="text-sm font-medium text-[#9A6B16] dark:text-[#D4A64A] hover:text-[#181411] dark:hover:text-white transition-colors"
            >
              {user ? 'Write a Review' : 'Sign in to Leave a Review'}
            </Link>
          </div>

          {safeReviews.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-[#171717] border border-[#E5DEC9] dark:border-white/10 p-10 text-center max-w-2xl mx-auto space-y-3">
              <p className="font-display text-xl text-[#181411] dark:text-white">
                Be the First to Share Your Experience
              </p>
              <p className="text-sm text-[#5C5147] dark:text-[#E7DCCB]/75">
                We only display genuine reviews submitted by verified guests in our database. Dine with us or place an order and share your honest feedback from your customer account.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {safeReviews.slice(0, 6).map((r) => (
                <div
                  key={r.id}
                  className="p-6 rounded-xl bg-white dark:bg-[#171717] border border-[#E5DEC9] dark:border-white/10 space-y-3"
                >
                  <div className="flex items-center gap-1 text-[#9A6B16] dark:text-[#D4A64A]">
                    {Array.from({ length: r.rating }).map((_, idx) => (
                      <Star key={idx} className="w-4 h-4 fill-current" />
                    ))}
                  </div>
                  <p className="text-sm text-[#5C5147] dark:text-[#E7DCCB]/90 leading-relaxed">
                    "{r.review_text}"
                  </p>
                  <div className="pt-2 border-t border-[#E5DEC9] dark:border-white/10 flex items-center justify-between text-xs text-[#73675B] dark:text-[#E7DCCB]/60">
                    <span className="font-semibold text-[#181411] dark:text-white">
                      {r.customer_name}
                    </span>
                    <span>{new Date(r.created_at).toLocaleDateString('en-PK')}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* 9. Visit & Direct Hospitality CTA */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-20 space-y-12">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="p-6 rounded-xl bg-white dark:bg-[#171717] border border-[#E5DEC9] dark:border-white/10 flex items-start gap-3.5">
            <MapPin className="w-5 h-5 text-[#B5121B] shrink-0 mt-0.5" />
            <div>
              <h3 className="font-display text-base font-semibold text-[#181411] dark:text-white">
                Gulberg Flagship
              </h3>
              <p className="text-xs text-[#5C5147] dark:text-[#E7DCCB]/75 mt-1 leading-relaxed">
                {settings?.address || 'Plot 48, Block C-3, Main Boulevard Gulberg III, Lahore'}
              </p>
            </div>
          </div>
          <div className="p-6 rounded-xl bg-white dark:bg-[#171717] border border-[#E5DEC9] dark:border-white/10 flex items-start gap-3.5">
            <Clock className="w-5 h-5 text-[#9A6B16] dark:text-[#D4A64A] shrink-0 mt-0.5" />
            <div>
              <h3 className="font-display text-base font-semibold text-[#181411] dark:text-white">
                Daily Kitchen Hours
              </h3>
              <p className="text-xs text-[#5C5147] dark:text-[#E7DCCB]/75 mt-1 leading-relaxed">
                {settings?.opening_hours || 'Mon – Sun: 12:00 PM – 12:30 AM'}
              </p>
            </div>
          </div>
          <div className="p-6 rounded-xl bg-white dark:bg-[#171717] border border-[#E5DEC9] dark:border-white/10 flex items-start gap-3.5">
            <Phone className="w-5 h-5 text-[#9A6B16] dark:text-[#D4A64A] shrink-0 mt-0.5" />
            <div>
              <h3 className="font-display text-base font-semibold text-[#181411] dark:text-white">
                Hospitality Desk
              </h3>
              <p className="text-xs font-mono text-[#5C5147] dark:text-[#E7DCCB]/75 mt-1 tabular-nums">
                {settings?.phone || '+92 42 3578 4920'}
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl bg-gradient-to-br from-[#710D16] via-[#2C0B0E] to-[#0B0B0B] border border-[#D4A64A]/30 p-10 sm:p-14 text-center space-y-6">
          <h2 className="font-display text-3xl sm:text-4xl font-bold text-white text-balance">
            Craving Authentic Desi Food?
          </h2>
          <p className="text-base text-[#E7DCCB]/85 max-w-xl mx-auto">
            Order piping-hot karahi and charcoal BBQ straight to your door, or book a family table for tonight.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-4 pt-2">
            <Link
              to="/menu"
              className="px-7 py-3.5 rounded-lg bg-[#B5121B] hover:bg-[#710D16] text-white text-sm font-semibold transition-colors"
            >
              Order Now
            </Link>
            <Link
              to="/reservations"
              className="px-7 py-3.5 rounded-lg bg-[#D4A64A] hover:bg-[#c19338] text-[#0B0B0B] text-sm font-semibold transition-colors"
            >
              Reserve Your Table
            </Link>
          </div>
        </div>
      </section>

      <ProductModal product={selectedProduct} onClose={() => setSelectedProduct(null)} />
    </div>
  );
}
