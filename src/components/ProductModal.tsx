import { Flame, Heart, Minus, Plus, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useStore } from '../context/StoreContext';
import { formatPKR } from '../lib/api';
import type { Product, ProductVariant, SpiceLevel } from '../types';
import { DishImage } from './DishImage';

interface ProductModalProps {
  product: Product | null;
  onClose: () => void;
}

const SPICE_OPTIONS: { id: SpiceLevel; label: string }[] = [
  { id: 'mild', label: 'Mild' },
  { id: 'medium', label: 'Medium' },
  { id: 'spicy', label: 'Spicy' },
  { id: 'extra_spicy', label: 'Extra Spicy' },
];

export function ProductModal({ product, onClose }: ProductModalProps) {
  const { addToCart, isFavorite, toggleFavorite } = useStore();
  const [selectedVariant, setSelectedVariant] = useState<ProductVariant | null>(null);
  const [spiceLevel, setSpiceLevel] = useState<SpiceLevel>('medium');
  const [selectedCustomIds, setSelectedCustomIds] = useState<string[]>([]);
  const [quantity, setQuantity] = useState(1);
  const [instructions, setInstructions] = useState('');

  useEffect(() => {
    if (product) {
      setSelectedVariant(product.variants[0] || null);
      setSpiceLevel(product.spice_level || 'medium');
      setSelectedCustomIds([]);
      setQuantity(1);
      setInstructions('');
    }
  }, [product]);

  if (!product) return null;

  const effectiveBasePrice =
    product.discount_price && product.discount_price < product.price
      ? product.discount_price
      : product.price;
  const baseOrVariantPrice = selectedVariant ? selectedVariant.price : effectiveBasePrice;

  const customizations = product.customizations || [];
  const addonsTotal = selectedCustomIds.reduce((sum, id) => {
    const found = customizations.find((c) => c.id === id);
    return sum + (found?.price || 0);
  }, 0);

  const unitTotal = baseOrVariantPrice + addonsTotal;
  const isTracked = Boolean(product.track_inventory);
  const stockQty = typeof product.stock_quantity === 'number' ? product.stock_quantity : 99;
  const maxAllowedQty = isTracked ? Math.max(1, Math.min(20, stockQty)) : 20;
  const isOutOfStock = !product.is_available || (isTracked && stockQty <= 0);
  const isLowStock =
    !isOutOfStock &&
    isTracked &&
    stockQty <= (product.low_stock_threshold ?? 8);
  const favorited = isFavorite(product.id);

  const toggleCustomOption = (id: string) => {
    setSelectedCustomIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleAdd = () => {
    addToCart(product, selectedVariant, quantity, instructions, {
      spiceLevel: product.spice_level === 'none' ? 'none' : spiceLevel,
      customizationIds: selectedCustomIds,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-black/75 backdrop-blur-sm" onClick={onClose} />
      <div className="relative z-10 w-full max-w-3xl max-h-[90vh] overflow-y-auto bg-white dark:bg-[#171717] border border-[#E5DEC9] dark:border-white/10 rounded-2xl shadow-2xl grid grid-cols-1 md:grid-cols-2">
        <div className="absolute top-3 right-3 z-20 flex items-center gap-2">
          <button
            type="button"
            onClick={() => toggleFavorite(product.id)}
            aria-label={favorited ? 'Remove from favorites' : 'Save to favorites'}
            className={`w-9 h-9 rounded-full border flex items-center justify-center transition-colors ${
              favorited
                ? 'bg-[#B5121B] border-[#B5121B] text-white'
                : 'bg-black/70 border-white/15 text-white hover:border-[#D4A64A]'
            }`}
          >
            <Heart className={`w-4 h-4 ${favorited ? 'fill-current' : ''}`} />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dish details"
            className="w-9 h-9 rounded-full bg-black/70 border border-white/15 text-white flex items-center justify-center hover:bg-[#B5121B] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="relative aspect-[4/3] md:aspect-auto md:h-full bg-[#F2ECE1] dark:bg-[#0B0B0B]">
          <DishImage
            src={product.image_url}
            alt={product.name}
            className="w-full h-full object-cover"
          />
        </div>

        <div className="p-6 flex flex-col justify-between space-y-5">
          <div className="space-y-4">
            <div>
              <p className="text-xs font-medium text-[#9A6B16] dark:text-[#D4A64A] tracking-wide">
                {product.category_name || 'Lazat Kitchen'} ·{' '}
                {isOutOfStock ? 'Unavailable' : 'Available Today'} ·{' '}
                {product.preparation_time || 25} mins
                {product.is_vegetarian ? ' · Vegetarian' : ''}
              </p>
              <h2 className="font-display text-2xl font-bold text-[#181411] dark:text-white mt-1">
                {product.name}
              </h2>
              <p className="text-sm text-[#5C5147] dark:text-[#E7DCCB]/80 mt-2 leading-relaxed">
                {product.description}
              </p>

              {(product.serving_info || isLowStock) && (
                <div className="mt-2.5 flex flex-wrap items-center gap-3 text-xs">
                  {product.serving_info && (
                    <span className="text-[#5C5147] dark:text-[#E7DCCB]/75 font-medium">
                      Serving: {product.serving_info}
                    </span>
                  )}
                  {isLowStock && (
                    <span className="text-[#B5121B] font-semibold">
                      Only {stockQty} serving{stockQty === 1 ? '' : 's'} remaining today
                    </span>
                  )}
                </div>
              )}
            </div>

            {product.variants.length > 0 && (
              <div>
                <label className="block text-xs font-semibold text-[#181411] dark:text-[#E7DCCB] mb-2">
                  Select Portion / Serving Size
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {product.variants.map((v) => {
                    const active = selectedVariant?.id === v.id;
                    return (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => setSelectedVariant(v)}
                        className={`px-3 py-2.5 rounded-lg border text-left transition-colors ${
                          active
                            ? 'bg-[#B5121B]/10 dark:bg-[#710D16]/40 border-[#9A6B16] dark:border-[#D4A64A] text-[#181411] dark:text-white'
                            : 'bg-[#FAF7F2] dark:bg-[#0B0B0B] border-[#E5DEC9] dark:border-white/10 text-[#5C5147] dark:text-[#E7DCCB]/80 hover:border-[#9A6B16]/50 dark:hover:border-white/30'
                        }`}
                      >
                        <div className="text-xs font-semibold">{v.label}</div>
                        <div className="text-xs font-mono text-[#9A6B16] dark:text-[#D4A64A] tabular-nums mt-0.5">
                          {formatPKR(v.price)}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {product.spice_level !== 'none' && (
              <div>
                <label className="flex items-center gap-1.5 text-xs font-semibold text-[#181411] dark:text-[#E7DCCB] mb-2">
                  <Flame className="w-3.5 h-3.5 text-[#B5121B]" />
                  Spice Preference
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  {SPICE_OPTIONS.map((opt) => {
                    const active = spiceLevel === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setSpiceLevel(opt.id)}
                        className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                          active
                            ? 'bg-[#B5121B] border-[#B5121B] text-white'
                            : 'bg-[#FAF7F2] dark:bg-[#0B0B0B] border-[#E5DEC9] dark:border-white/10 text-[#5C5147] dark:text-[#E7DCCB]/80 hover:border-[#9A6B16]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {customizations.length > 0 && (
              <div>
                <label className="block text-xs font-semibold text-[#181411] dark:text-[#E7DCCB] mb-2">
                  Optional Add-ons & Sides
                </label>
                <div className="space-y-1.5">
                  {customizations.map((opt) => {
                    const checked = selectedCustomIds.includes(opt.id);
                    return (
                      <label
                        key={opt.id}
                        className={`flex items-center justify-between px-3 py-2 rounded-lg border cursor-pointer text-xs transition-colors ${
                          checked
                            ? 'bg-[#B5121B]/10 dark:bg-[#710D16]/35 border-[#9A6B16] dark:border-[#D4A64A] text-[#181411] dark:text-white'
                            : 'bg-[#FAF7F2] dark:bg-[#0B0B0B] border-[#E5DEC9] dark:border-white/10 text-[#5C5147] dark:text-[#E7DCCB]/85'
                        }`}
                      >
                        <span className="flex items-center gap-2 font-medium">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleCustomOption(opt.id)}
                            className="accent-[#B5121B]"
                          />
                          {opt.name}
                        </span>
                        <span className="font-mono text-[#9A6B16] dark:text-[#D4A64A] tabular-nums">
                          {opt.price > 0 ? `+${formatPKR(opt.price)}` : 'Included'}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            {(product.ingredients || product.allergens) ? (
              <div className="p-3 rounded-lg bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/10 space-y-1.5 text-xs">
                {product.ingredients && (
                  <p className="text-[#5C5147] dark:text-[#E7DCCB]/80">
                    <span className="font-semibold text-[#181411] dark:text-white">Key Ingredients: </span>
                    {product.ingredients}
                  </p>
                )}
                {product.allergens && (
                  <p className="text-[#B5121B] dark:text-[#E7DCCB]">
                    <span className="font-semibold">Allergen Notice: </span>
                    {product.allergens}
                  </p>
                )}
              </div>
            ) : (
              <p className="text-[11px] text-[#73675B] dark:text-[#E7DCCB]/55 leading-relaxed">
                Prepared fresh to order in pure spices. Please mention any dietary allergies in your cooking note below or call our hospitality desk.
              </p>
            )}

            <div>
              <label className="block text-xs font-semibold text-[#181411] dark:text-[#E7DCCB] mb-1.5">
                Special Cooking Instructions (Optional)
              </label>
              <input
                type="text"
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                placeholder="e.g. Extra ginger, less oil, well done"
                className="w-full px-3 py-2 rounded-lg bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/10 text-xs text-[#181411] dark:text-white placeholder:text-[#73675B]/70 dark:placeholder:text-[#E7DCCB]/40 focus:outline-none focus:border-[#9A6B16] dark:focus:border-[#D4A64A]"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-[#E5DEC9] dark:border-white/10 flex items-center justify-between gap-4">
            <div className="inline-flex items-center rounded-lg bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/10">
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                aria-label="Decrease quantity"
                className="w-10 h-10 flex items-center justify-center text-[#5C5147] dark:text-[#E7DCCB] hover:text-[#181411] dark:hover:text-white"
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="w-9 text-center text-sm font-mono tabular-nums text-[#181411] dark:text-white">
                {quantity}
              </span>
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.min(maxAllowedQty, q + 1))}
                aria-label="Increase quantity"
                className="w-10 h-10 flex items-center justify-center text-[#5C5147] dark:text-[#E7DCCB] hover:text-[#181411] dark:hover:text-white"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              disabled={isOutOfStock}
              onClick={handleAdd}
              className="flex-1 py-3 px-4 rounded-lg bg-[#B5121B] hover:bg-[#710D16] disabled:bg-black/10 dark:disabled:bg-white/10 disabled:text-black/40 dark:disabled:text-white/40 text-white text-sm font-semibold transition-colors tabular-nums"
            >
              {!isOutOfStock
                ? `Add to Cart · ${formatPKR(unitTotal * quantity)}`
                : 'Currently Unavailable'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
