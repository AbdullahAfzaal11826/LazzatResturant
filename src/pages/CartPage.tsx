import { ArrowRight, Minus, Plus, ShoppingBag, Tag, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { DishImage } from '../components/DishImage';
import { useStore } from '../context/StoreContext';
import { formatPKR } from '../lib/api';

export function CartPage() {
  const {
    cart,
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
    selectedOrderType,
    setSelectedOrderType,
    settings,
  } = useStore();
  const [couponInput, setCouponInput] = useState('');
  const [couponError, setCouponError] = useState('');
  const navigate = useNavigate();

  const handleCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!couponInput.trim()) return;
    setCouponError('');
    try {
      await applyCouponCode(couponInput);
      setCouponInput('');
    } catch (err) {
      setCouponError(err instanceof Error ? err.message : 'Invalid coupon code');
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF7F2] dark:bg-[#0B0B0B] py-12 transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-10">
        <div className="border-b border-[#E5DEC9] dark:border-white/10 pb-6">
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#181411] dark:text-white">
            Shopping Cart
          </h1>
          <p className="text-sm text-[#5C5147] dark:text-[#E7DCCB]/75 mt-1">
            Review your selected dishes, adjust portions, and apply promo codes.
          </p>
        </div>

        {cart.length === 0 ? (
          <div className="rounded-2xl bg-white dark:bg-[#171717] border border-[#E5DEC9] dark:border-white/10 p-14 text-center max-w-xl mx-auto space-y-4">
            <div className="w-16 h-16 rounded-full bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/10 flex items-center justify-center mx-auto">
              <ShoppingBag className="w-7 h-7 text-[#9A6B16] dark:text-[#D4A64A]" />
            </div>
            <h2 className="font-display text-2xl font-semibold text-[#181411] dark:text-white">
              Your Cart Is Empty
            </h2>
            <p className="text-sm text-[#5C5147] dark:text-[#E7DCCB]/75">
              Browse our authentic Punjabi karahis, charcoal grills, and freshly baked naan to begin your order.
            </p>
            <Link
              to="/menu"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#B5121B] hover:bg-[#710D16] text-white text-sm font-semibold"
            >
              Browse Our Menu <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
            <div className="lg:col-span-2 space-y-4">
              {cart.map((item) => (
                <div
                  key={item.key}
                  className="p-4 sm:p-5 rounded-xl bg-white dark:bg-[#171717] border border-[#E5DEC9] dark:border-white/10 flex flex-col sm:flex-row gap-4 sm:items-center"
                >
                  <DishImage
                    src={item.image_url}
                    alt={item.name}
                    className="w-full sm:w-28 h-40 sm:h-24 rounded-lg object-cover shrink-0"
                  />

                  <div className="flex-1 min-w-0 space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="font-display text-lg font-semibold text-[#181411] dark:text-white">
                          {item.name}
                        </h3>
                        <p className="text-xs font-mono text-[#9A6B16] dark:text-[#D4A64A] tabular-nums">
                          {formatPKR(item.unit_price)} each
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeFromCart(item.key)}
                        className="text-[#73675B] dark:text-[#E7DCCB]/50 hover:text-[#B5121B] p-1"
                        aria-label={`Remove ${item.name}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    {item.customization_labels && item.customization_labels.length > 0 && (
                      <p className="text-xs text-[#9A6B16] dark:text-[#D4A64A]">
                        Add-ons: {item.customization_labels.join(' · ')}
                      </p>
                    )}

                    {item.special_instructions && (
                      <p className="text-xs text-[#5C5147] dark:text-[#E7DCCB]/70 italic">
                        Instructions: {item.special_instructions}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      {item.variants.length > 1 ? (
                        <select
                          value={item.variant_id ?? ''}
                          onChange={(e) => {
                            const found = item.variants.find((v) => v.id === Number(e.target.value));
                            if (found) updateVariant(item.key, found);
                          }}
                          className="bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/10 rounded-lg px-3 py-1.5 text-xs text-[#181411] dark:text-[#E7DCCB]"
                        >
                          {item.variants.map((v) => (
                            <option key={v.id} value={v.id}>
                              {v.label} ({formatPKR(v.price)})
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="text-xs text-[#5C5147] dark:text-[#E7DCCB]/70">
                          {item.variant_label}
                        </span>
                      )}

                      <div className="flex items-center gap-4">
                        <div className="inline-flex items-center rounded-lg bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/10">
                          <button
                            type="button"
                            onClick={() => updateQuantity(item.key, item.quantity - 1)}
                            className="w-8 h-8 flex items-center justify-center text-[#5C5147] dark:text-[#E7DCCB]"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="w-8 text-center text-xs font-mono text-[#181411] dark:text-white tabular-nums">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateQuantity(item.key, item.quantity + 1)}
                            className="w-8 h-8 flex items-center justify-center text-[#5C5147] dark:text-[#E7DCCB]"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <span className="text-sm font-mono font-semibold text-[#181411] dark:text-white tabular-nums min-w-[90px] text-right">
                          {formatPKR(item.unit_price * item.quantity)}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="p-6 rounded-2xl bg-white dark:bg-[#171717] border border-[#E5DEC9] dark:border-white/10 space-y-5">
              <h2 className="font-display text-xl font-bold text-[#181411] dark:text-white">
                Order Summary
              </h2>

              <div>
                <label className="block text-xs font-semibold text-[#5C5147] dark:text-[#E7DCCB] mb-2">
                  Order Type
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedOrderType('delivery')}
                    className={`py-2 px-3 rounded-lg text-xs font-semibold border transition-colors ${
                      selectedOrderType === 'delivery'
                        ? 'bg-[#B5121B]/10 dark:bg-[#710D16]/40 border-[#9A6B16] dark:border-[#D4A64A] text-[#181411] dark:text-white'
                        : 'bg-[#FAF7F2] dark:bg-[#0B0B0B] border-[#E5DEC9] dark:border-white/10 text-[#5C5147] dark:text-[#E7DCCB]/75'
                    }`}
                  >
                    Home Delivery
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedOrderType('pickup')}
                    className={`py-2 px-3 rounded-lg text-xs font-semibold border transition-colors ${
                      selectedOrderType === 'pickup'
                        ? 'bg-[#B5121B]/10 dark:bg-[#710D16]/40 border-[#9A6B16] dark:border-[#D4A64A] text-[#181411] dark:text-white'
                        : 'bg-[#FAF7F2] dark:bg-[#0B0B0B] border-[#E5DEC9] dark:border-white/10 text-[#5C5147] dark:text-[#E7DCCB]/75'
                    }`}
                  >
                    Pickup
                  </button>
                </div>
              </div>

              {appliedCoupon ? (
                <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-[#B5121B]/10 dark:bg-[#710D16]/25 border border-[#9A6B16]/30 dark:border-[#D4A64A]/30 text-xs">
                  <span className="flex items-center gap-1.5 text-[#9A6B16] dark:text-[#D4A64A] font-medium">
                    <Tag className="w-3.5 h-3.5" />
                    {appliedCoupon.code} (-{formatPKR(discountAmount)})
                  </span>
                  <button
                    type="button"
                    onClick={removeCoupon}
                    className="text-[#5C5147] dark:text-[#E7DCCB] underline"
                  >
                    Remove
                  </button>
                </div>
              ) : (
                <form onSubmit={handleCoupon} className="space-y-1.5">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={couponInput}
                      onChange={(e) => setCouponInput(e.target.value)}
                      placeholder="Promo code"
                      className="flex-1 px-3 py-2 rounded-lg bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/10 text-xs text-[#181411] dark:text-white"
                    />
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-lg bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/15 text-xs font-semibold text-[#9A6B16] dark:text-[#D4A64A] hover:border-[#9A6B16] dark:hover:border-[#D4A64A]"
                    >
                      Apply
                    </button>
                  </div>
                  {couponError && <p className="text-xs text-[#B5121B]">{couponError}</p>}
                </form>
              )}

              <div className="space-y-2 text-sm pt-2 border-t border-[#E5DEC9] dark:border-white/10">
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
                <div className="flex justify-between text-base font-semibold text-[#181411] dark:text-white pt-2 border-t border-[#E5DEC9] dark:border-white/10">
                  <span>Total</span>
                  <span className="font-mono text-[#9A6B16] dark:text-[#D4A64A] tabular-nums">
                    {formatPKR(totalAmount)}
                  </span>
                </div>
              </div>

              {settings && subtotal < settings.min_order_amount ? (
                <p className="text-xs text-[#B5121B]">
                  Minimum order amount is {formatPKR(settings.min_order_amount)}.
                </p>
              ) : null}

              <button
                type="button"
                disabled={Boolean(settings && subtotal < settings.min_order_amount)}
                onClick={() => navigate('/checkout')}
                className="w-full py-3.5 rounded-lg bg-[#B5121B] hover:bg-[#710D16] disabled:opacity-50 text-white text-sm font-semibold transition-colors"
              >
                Proceed to Checkout
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
