import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { DishImage } from '../components/DishImage';
import { useStore } from '../context/StoreContext';
import { apiFetch } from '../lib/api';
import type { GalleryImage } from '../types';

const GALLERY_CATEGORIES = [
  'All',
  'Karahi',
  'BBQ & Grills',
  'Traditional Food',
  'Restaurant Interior',
  'Family Dining',
  'Special Platters',
];

export function GalleryPage() {
  const { supabaseConfigured, schemaReady, loadingStore } = useStore();
  const [images, setImages] = useState<GalleryImage[]>([]);
  const [category, setCategory] = useState('All');
  const [loading, setLoading] = useState(true);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  useEffect(() => {
    if (loadingStore) return;
    if (!supabaseConfigured || !schemaReady) {
      setImages([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    apiFetch<GalleryImage[]>(`/api/gallery?category=${encodeURIComponent(category)}`)
      .then((data) => setImages(Array.isArray(data) ? data : []))
      .catch(() => setImages([]))
      .finally(() => setLoading(false));
  }, [category, loadingStore, supabaseConfigured, schemaReady]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (lightboxIndex === null) return;
      if (e.key === 'Escape') setLightboxIndex(null);
      if (e.key === 'ArrowRight') setLightboxIndex((i) => (i !== null ? (i + 1) % images.length : null));
      if (e.key === 'ArrowLeft')
        setLightboxIndex((i) => (i !== null ? (i - 1 + images.length) % images.length : null));
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxIndex, images.length]);

  const activeImage = lightboxIndex !== null ? images[lightboxIndex] : null;

  return (
    <div className="min-h-screen bg-[#FAF7F2] dark:bg-[#0B0B0B] py-12 transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-10">
        <div className="border-b border-[#E5DEC9] dark:border-white/10 pb-8 space-y-3">
          <p className="text-xs font-medium tracking-widest text-[#9A6B16] dark:text-[#D4A64A] uppercase">
            Inside Lazat Restaurant
          </p>
          <h1 className="font-display text-3xl sm:text-5xl font-bold text-[#181411] dark:text-white">
            Our Gallery
          </h1>
          <p className="text-sm sm:text-base text-[#5C5147] dark:text-[#E7DCCB]/80 max-w-2xl">
            From sizzling iron karahis and charcoal platters to our warm family dining hall.
          </p>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          {GALLERY_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => {
                setCategory(cat);
                setLightboxIndex(null);
              }}
              className={`px-4 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                category === cat
                  ? 'bg-[#B5121B] text-white'
                  : 'bg-white dark:bg-[#171717] border border-[#E5DEC9] dark:border-white/10 text-[#5C5147] dark:text-[#E7DCCB]/80 hover:text-[#181411] dark:hover:text-white'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className="aspect-[4/3] rounded-xl bg-white dark:bg-[#171717] border border-[#E5DEC9] dark:border-white/10 animate-pulse"
              />
            ))}
          </div>
        ) : images.length === 0 ? (
          <div className="p-12 rounded-2xl bg-white dark:bg-[#171717] border border-[#E5DEC9] dark:border-white/10 text-center text-sm text-[#5C5147] dark:text-[#E7DCCB]/70">
            No photographs found in this category yet.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {images.map((img, idx) => (
              <button
                key={img.id}
                type="button"
                onClick={() => setLightboxIndex(idx)}
                className="group relative aspect-[4/3] rounded-xl overflow-hidden bg-white dark:bg-[#171717] border border-[#E5DEC9] dark:border-white/10 hover:border-[#9A6B16] dark:hover:border-[#D4A64A]/60 text-left transition-all"
              >
                <DishImage
                  src={img.image_url}
                  alt={img.title}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent opacity-90 flex flex-col justify-end p-5">
                  <span className="text-[11px] font-medium text-[#D4A64A]">{img.category}</span>
                  <h3 className="font-display text-lg font-semibold text-white mt-0.5">
                    {img.title}
                  </h3>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Lightbox */}
      {activeImage && lightboxIndex !== null && (
        <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex items-center justify-center p-4">
          <button
            type="button"
            onClick={() => setLightboxIndex(null)}
            aria-label="Close lightbox"
            className="absolute top-5 right-5 w-10 h-10 rounded-full bg-[#171717] border border-white/15 text-white flex items-center justify-center hover:bg-[#B5121B]"
          >
            <X className="w-5 h-5" />
          </button>

          {images.length > 1 && (
            <>
              <button
                type="button"
                aria-label="Previous image"
                onClick={() => setLightboxIndex((lightboxIndex - 1 + images.length) % images.length)}
                className="absolute left-4 sm:left-8 w-11 h-11 rounded-full bg-[#171717]/90 border border-white/15 text-white flex items-center justify-center hover:border-[#D4A64A]"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                aria-label="Next image"
                onClick={() => setLightboxIndex((lightboxIndex + 1) % images.length)}
                className="absolute right-4 sm:right-8 w-11 h-11 rounded-full bg-[#171717]/90 border border-white/15 text-white flex items-center justify-center hover:border-[#D4A64A]"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </>
          )}

          <div className="max-w-4xl w-full space-y-4">
            <div className="rounded-xl overflow-hidden border border-white/15 bg-[#0B0B0B] max-h-[75vh] flex items-center justify-center">
              <DishImage
                src={activeImage.image_url}
                alt={activeImage.title}
                className="max-h-[75vh] w-auto object-contain"
              />
            </div>
            <div className="flex items-center justify-between text-sm px-1">
              <div>
                <span className="text-xs text-[#D4A64A]">{activeImage.category}</span>
                <h3 className="font-display text-xl text-white">{activeImage.title}</h3>
              </div>
              <span className="font-mono text-xs text-[#E7DCCB]/60 tabular-nums">
                {lightboxIndex + 1} / {images.length}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
