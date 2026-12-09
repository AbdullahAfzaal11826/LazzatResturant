import { Minus, Plus, ShoppingBag, Tag, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useStore } from '../context/StoreContext';
import { formatPKR } from '../lib/api';
import { DishImage } from './DishImage';

export function CartDrawer() {
  const {
    cart,
    cartOpen,
    setCartOpen,
    updateQuantity,
    updateVariant,
    removeFromCart,
    subtotal,
    deliveryFee,
    discountAmount,
    totalAmount,
    appliedCoupon,
    applyCouponCode,
    removeCoupon,
    settings,
  } = useStore();
  const [couponInput, setCouponInput] = useState('');
  const [couponError, setCouponError] = useState('');
  const [applying, setApplying] = useState(false);
  const navigate = useNavigate();

  if (!cartOpen) return null;

  const handleApplyCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!couponInput.trim()) return;
    setCouponError('');
    setApplying(true);
    try {
      await applyCouponCode(couponInput);
      setCouponInput('');
    } catch (err) {
      setCouponError(err instanceof Error ? err.message : 'Invalid coupon');
    } finally {
      setApplying(false);
    }
  };

  const freeThreshold = settings?.free_delivery_threshold || 3000;
  const remainingForFree = Math.max(0, freeThreshold - subtotal);

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-black/70 backdrop-blur-sm"
        onClick={() => setCartOpen(false)}
      />
      <aside className="relative w-full max-w-md bg-white dark:bg-[#171717] border-l border-[#E5DEC9] dark:border-white/10 h-full flex flex-col z-10 shadow-2xl">
        <div className="px-6 py-5 border-b border-[#E5DEC9] dark:border-white/10 flex items-center justify-between">
          <div>
            <h2 className="font-display text-xl font-semibold text-[#181411] dark:text-white">
              Your Order
            </h2>
            <p className="text-xs text-[#73675B] dark:text-[#E7DCCB]/70">
              Freshly prepared upon confirmation
            </p>
          </div>
          <button
            type="button"
            onClick={() => setCartOpen(false)}
            aria-label="Close cart"
            className="w-9 h-9 rounded-lg bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/10 flex items-center justify-center text-[#5C5147] dark:text-[#E7DCCB] hover:text-[#181411] dark:hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {cart.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center px-6 text-center">
            <div className="w-16 h-16 rounded-full bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/10 flex items-center justify-center mb-4">
              <ShoppingBag className="w-7 h-7 text-[#9A6B16] dark:text-[#D4A64A]" />
            </div>
            <h3 className="font-display text-lg font-semibold text-[#181411] dark:text-white mb-2">
              Your cart is empty
            </h3>
            <p className="text-sm text-[#5C5147] dark:text-[#E7DCCB]/70 mb-6 max-w-xs">
              Explore our sizzling karahis, charcoal grills, and freshly baked Roghni naan.
            </p>
            <button
              type="button"
              onClick={() => {
                setCartOpen(false);
                navigate('/menu');
              }}
              className="px-6 py-3 rounded-lg bg-[#B5121B] hover:bg-[#710D16] text-white text-sm font-semibold transition-colors"
            >
              Explore Our Menu
            </button>
          </div>
        ) : (
          <>
            {remainingForFree > 0 ? (
              <div className="px-6 py-2.5 bg-[#FAF7F2] dark:bg-[#0B0B0B] border-b border-[#E5DEC9] dark:border-white/10 text-xs text-[#5C5147] dark:text-[#E7DCCB]">
                Add{' '}
                <span className="text-[#9A6B16] dark:text-[#D4A64A] font-semibold tabular-nums">
                  {formatPKR(remainingForFree)}
                </span>{' '}
                more for complimentary delivery.
              </div>
            ) : (
              <div className="px-6 py-2.5 bg-[#B5121B]/10 dark:bg-[#710D16]/25 border-b border-[#9A6B16]/20 dark:border-[#D4A64A]/20 text-xs text-[#9A6B16] dark:text-[#D4A64A] font-medium">
                You qualify for complimentary home delivery.
              </div>
            )}

            <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
              {cart.map((item) => (
                <div
                  key={item.key}
                  className="p-3.5 rounded-xl bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/10 flex gap-3.5"
                >
                  <DishImage
                    src={item.image_url}
                    alt={item.name}
                    className="w-20 h-20 rounded-lg object-cover shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <h4 className="text-sm font-semibold text-[#181411] dark:text-white truncate">
                        {item.name}
                      </h4>
                      <button
                        type="button"
                        onClick={() => removeFromCart(item.key)}
                        aria-label={`Remove ${item.name}`}
                        className="text-[#73675B] dark:text-[#E7DCCB]/50 hover:text-[#B5121B] transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    {item.variants.length > 1 ? (
                      <select
                        value={item.variant_id ?? ''}
                        onChange={(e) => {
                          const found = item.variants.find((v) => v.id === Number(e.target.value));
                          if (found) updateVariant(item.key, found);
                        }}
                        className="mt-1.5 w-full bg-white dark:bg-[#171717] border border-[#E5DEC9] dark:border-white/10 rounded px-2 py-1 text-xs text-[#181411] dark:text-[#E7DCCB]"
                      >
                        {item.variants.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.label} — {formatPKR(v.price)}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <p className="text-xs text-[#73675B] dark:text-[#E7DCCB]/60 mt-0.5">
                        {item.variant_label}
                      </p>
                    )}

                    {item.customization_labels && item.customization_labels.length > 0 && (
                      <p className="text-[11px] text-[#9A6B16] dark:text-[#D4A64A] mt-1 truncate">
                        {item.customization_labels.join(' · ')}
                      </p>
                    )}

                    {item.special_instructions && (
                      <p className="text-[11px] text-[#73675B] dark:text-[#E7DCCB]/75 mt-0.5 italic truncate">
                        {item.special_instructions}
                      </p>
                    )}

                    <div className="mt-3 flex items-center justify-between">
                      <div className="inline-flex items-center rounded-lg bg-white dark:bg-[#171717] border border-[#E5DEC9] dark:border-white/10">
                        <button
                          type="button"
                          onClick={() => updateQuantity(item.key, item.quantity - 1)}
                          aria-label="Decrease quantity"
                          className="w-7 h-7 flex items-center justify-center text-[#5C5147] dark:text-[#E7DCCB] hover:text-[#181411] dark:hover:text-white"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="w-7 text-center text-xs font-mono tabular-nums text-[#181411] dark:text-white">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateQuantity(item.key, item.quantity + 1)}
                          aria-label="Increase quantity"
                          className="w-7 h-7 flex items-center justify-center text-[#5C5147] dark:text-[#E7DCCB] hover:text-[#181411] dark:hover:text-white"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <span className="text-sm font-mono font-semibold text-[#9A6B16] dark:text-[#D4A64A] tabular-nums">
                        {formatPKR(item.unit_price * item.quantity)}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="p-6 bg-[#FAF7F2] dark:bg-[#0B0B0B] border-t border-[#E5DEC9] dark:border-white/10 space-y-4">
              {appliedCoupon ? (
                <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-[#B5121B]/10 dark:bg-[#710D16]/25 border border-[#9A6B16]/30 dark:border-[#D4A64A]/30 text-xs">
                  <span className="flex items-center gap-1.5 text-[#9A6B16] dark:text-[#D4A64A] font-medium">
                    <Tag className="w-3.5 h-3.5" />
                    {appliedCoupon.code} applied (-{formatPKR(discountAmount)})
                  </span>
                  <button
                    type="button"
                    onClick={removeCoupon}
                    className="text-[#5C5147] dark:text-[#E7DCCB]/70 hover:text-[#181411] dark:hover:text-white underline"
                  >
                    Remove
                  </button>
                </div>
              ) : (
                <form onSubmit={handleApplyCoupon} className="space-y-1.5">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={couponInput}
                      onChange={(e) => setCouponInput(e.target.value)}
                      placeholder="Coupon code (e.g. LAZAT10)"
                      className="flex-1 px-3 py-2 rounded-lg bg-white dark:bg-[#171717] border border-[#E5DEC9] dark:border-white/10 text-xs text-[#181411] dark:text-white placeholder:text-[#73675B]/70 dark:placeholder:text-[#E7DCCB]/40 focus:outline-none focus:border-[#9A6B16] dark:focus:border-[#D4A64A]"
                    />
                    <button
                      type="submit"
                      disabled={applying}
                      className="px-4 py-2 rounded-lg bg-white dark:bg-[#171717] border border-[#E5DEC9] dark:border-white/15 hover:border-[#9A6B16] dark:hover:border-[#D4A64A] text-xs font-semibold text-[#9A6B16] dark:text-[#D4A64A] transition-colors"
                    >
                      {applying ? '...' : 'Apply'}
                    </button>
                  </div>
                  {couponError && <p className="text-xs text-[#B5121B]">{couponError}</p>}
                </form>
              )}

              <div className="space-y-1.5 text-sm">
                <div className="flex justify-between text-[#5C5147] dark:text-[#E7DCCB]/80">
                  <span>Subtotal</span>
                  <span className="font-mono tabular-nums">{formatPKR(subtotal)}</span>
                </div>
                {discountAmount > 0 && (
                  <div className="flex justify-between text-[#9A6B16] dark:text-[#D4A64A]">
                    <span>Discount</span>
                    <span className="font-mono tabular-nums">-{formatPKR(discountAmount)}</span>
                  </div>
                )}
                <div className="flex justify-between text-[#5C5147] dark:text-[#E7DCCB]/80">
                  <span>Delivery Fee</span>
                  <span className="font-mono tabular-nums">
                    {deliveryFee === 0 ? 'Free' : formatPKR(deliveryFee)}
                  </span>
                </div>
                <div className="pt-2 border-t border-[#E5DEC9] dark:border-white/10 flex justify-between text-base font-semibold text-[#181411] dark:text-white">
                  <span>Total</span>
                  <span className="font-mono text-[#9A6B16] dark:text-[#D4A64A] tabular-nums">
                    {formatPKR(totalAmount)}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <Link
                  to="/cart"
                  onClick={() => setCartOpen(false)}
                  className="py-3 rounded-lg border border-[#E5DEC9] dark:border-white/15 text-center text-xs font-semibold text-[#5C5147] dark:text-[#E7DCCB] hover:text-[#181411] dark:hover:text-white hover:border-[#9A6B16] dark:hover:border-white/30 transition-colors"
                >
                  View Cart
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setCartOpen(false);
                    navigate('/checkout');
                  }}
                  className="py-3 rounded-lg bg-[#B5121B] hover:bg-[#710D16] text-white text-xs font-semibold transition-colors"
                >
                  Checkout
                </button>
              </div>
            </div>
          </>
        )}
      </aside>
    </div>
  );
}
