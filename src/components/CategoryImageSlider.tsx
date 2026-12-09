import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { formatPKR } from '../lib/api';
import type { Category, Product } from '../types';
import { DishImage } from './DishImage';

interface CategoryImageSliderProps {
  category: Category;
  products: Product[];
  onSelectProduct: (product: Product) => void;
}

interface SlideItem {
  key: string;
  imageUrl: string;
  title: string;
  subtitle?: string;
  price?: number;
  product?: Product;
}

export function CategoryImageSlider({
  category,
  products,
  onSelectProduct,
}: CategoryImageSliderProps) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [visibleCount, setVisibleCount] = useState(3);
  const touchStartX = useRef<number | null>(null);

  useEffect(() => {
    const updateCount = () => {
      if (window.innerWidth < 640) setVisibleCount(1);
      else if (window.innerWidth < 1024) setVisibleCount(2);
      else setVisibleCount(3);
    };
    updateCount();
    window.addEventListener('resize', updateCount);
    return () => window.removeEventListener('resize', updateCount);
  }, []);

  const slides = useMemo<SlideItem[]>(() => {
    const items: SlideItem[] = [];
    const seenUrls = new Set<string>();

    const customUrls =
      category.slider_images && category.slider_images.length > 0
        ? category.slider_images
        : category.image_url
          ? [category.image_url]
          : [];

    for (let i = 0; i < customUrls.length; i++) {
      const url = customUrls[i].trim();
      if (!url || seenUrls.has(url)) continue;
      seenUrls.add(url);
      const matchedProduct = products.find((p) => p.image_url === url);
      items.push({
        key: `custom-${category.id}-${i}`,
        imageUrl: url,
        title: matchedProduct?.name || category.name,
        subtitle: matchedProduct ? 'Featured Dish' : 'Category Showcase',
        price: matchedProduct
          ? (matchedProduct.variants[0]?.price ??
            (matchedProduct.discount_price && matchedProduct.discount_price < matchedProduct.price
              ? matchedProduct.discount_price
              : matchedProduct.price))
          : undefined,
        product: matchedProduct,
      });
    }

    for (const product of products) {
      const url = (product.image_url || '').trim();
      if (!url || seenUrls.has(url)) continue;
      seenUrls.add(url);
      const displayPrice =
        product.variants[0]?.price ??
        (product.discount_price && product.discount_price < product.price
          ? product.discount_price
          : product.price);
      items.push({
        key: `prod-${product.id}`,
        imageUrl: url,
        title: product.name,
        subtitle: product.variants[0]?.label || category.name,
        price: displayPrice,
        product,
      });
    }

    return items;
  }, [category, products]);

  const effectiveVisible = Math.min(visibleCount, Math.max(1, slides.length));
  const maxIndex = Math.max(0, slides.length - effectiveVisible);

  useEffect(() => {
    setIndex(0);
  }, [category.id, slides.length]);

  useEffect(() => {
    if (index > maxIndex) setIndex(maxIndex);
  }, [index, maxIndex]);

  useEffect(() => {
    if (paused || maxIndex <= 0) return;
    const timer = setInterval(() => {
      setIndex((prev) => (prev >= maxIndex ? 0 : prev + 1));
    }, 4500);
    return () => clearInterval(timer);
  }, [paused, maxIndex]);

  if (slides.length === 0) return null;

  const goPrev = () => {
    if (maxIndex <= 0) return;
    setIndex((prev) => (prev <= 0 ? maxIndex : prev - 1));
  };

  const goNext = () => {
    if (maxIndex <= 0) return;
    setIndex((prev) => (prev >= maxIndex ? 0 : prev + 1));
  };

  return (
    <div
      className="relative rounded-2xl bg-white dark:bg-[#141414] border border-[#E5DEC9] dark:border-white/10 p-3 sm:p-4 space-y-3 shadow-sm dark:shadow-none"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onTouchStart={(e) => {
        touchStartX.current = e.touches[0]?.clientX ?? null;
      }}
      onTouchEnd={(e) => {
        if (touchStartX.current === null) return;
        const delta = (e.changedTouches[0]?.clientX ?? 0) - touchStartX.current;
        touchStartX.current = null;
        if (delta > 45) goPrev();
        else if (delta < -45) goNext();
      }}
    >
      <div className="flex items-center justify-between gap-3 px-1">
        <div className="min-w-0">
          <p className="text-[11px] font-medium tracking-widest text-[#9A6B16] dark:text-[#D4A64A] uppercase">
            {category.name} Gallery
          </p>
          {category.description && (
            <p className="text-xs text-[#73675B] dark:text-[#E7DCCB]/65 truncate">
              {category.description}
            </p>
          )}
        </div>

        {maxIndex > 0 && (
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={goPrev}
              aria-label={`Previous ${category.name} image`}
              className="w-8 h-8 rounded-full bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/15 hover:border-[#9A6B16] dark:hover:border-[#D4A64A] text-[#181411] dark:text-white flex items-center justify-center transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={goNext}
              aria-label={`Next ${category.name} image`}
              className="w-8 h-8 rounded-full bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/15 hover:border-[#9A6B16] dark:hover:border-[#D4A64A] text-[#181411] dark:text-white flex items-center justify-center transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      <div className="overflow-hidden rounded-xl">
        <div
          className="flex transition-transform duration-500 ease-out"
          style={{
            transform: `translateX(-${(index * 100) / effectiveVisible}%)`,
          }}
        >
          {slides.map((slide) => (
            <div
              key={slide.key}
              className="shrink-0 px-1.5"
              style={{ width: `${100 / effectiveVisible}%` }}
            >
              <div
                onClick={() => {
                  if (slide.product) onSelectProduct(slide.product);
                }}
                className={`group relative aspect-[16/10] rounded-xl overflow-hidden border border-white/10 bg-[#0B0B0B] ${
                  slide.product ? 'cursor-pointer hover:border-[#D4A64A]/60' : ''
                }`}
              >
                <DishImage
                  src={slide.imageUrl}
                  alt={slide.title}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/25 to-transparent flex flex-col justify-end p-3.5">
                  <div className="flex items-end justify-between gap-2">
                    <div className="min-w-0">
                      {slide.subtitle && (
                        <p className="text-[10px] font-medium uppercase tracking-wider text-[#D4A64A] truncate">
                          {slide.subtitle}
                        </p>
                      )}
                      <h4 className="font-display text-sm sm:text-base font-semibold text-white truncate">
                        {slide.title}
                      </h4>
                    </div>
                    {slide.price !== undefined && (
                      <span className="font-mono text-xs font-semibold text-[#D4A64A] tabular-nums shrink-0 bg-black/70 px-2 py-0.5 rounded border border-[#D4A64A]/30">
                        {formatPKR(slide.price)}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {maxIndex > 0 && (
        <div className="flex items-center justify-center gap-1.5 pt-0.5">
          {Array.from({ length: maxIndex + 1 }).map((_, dotIdx) => (
            <button
              key={dotIdx}
              type="button"
              onClick={() => setIndex(dotIdx)}
              aria-label={`Slide ${dotIdx + 1}`}
              className={`h-1.5 rounded-full transition-all ${
                dotIdx === index ? 'w-5 bg-[#D4A64A]' : 'w-1.5 bg-white/25 hover:bg-white/45'
              }`}
            />
          ))}
        </div>
      )}
    </div>
  );
}
