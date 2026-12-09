import { Award, CheckCircle2, CreditCard, Landmark, ShieldCheck, Smartphone, Tag, Truck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import { apiFetch, formatPKR } from '../lib/api';
import type { Address, CustomerCrmSummary, LoyaltySettings, Order, OrderItem, PaymentMethod } from '../types';

interface PaymentIntentResponse {
  provider: 'jazzcash' | 'easypaisa' | 'card' | 'bank_transfer';
  mode: 'live' | 'sandbox';
  providerRef: string;
  amount: number;
  currency: 'PKR';
  checkoutUrl?: string;
  formFields?: Record<string, string>;
  sandboxSignature?: string;
  instructions: string;
}

export function CheckoutPage() {
  const {
    cart,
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
    clearCart,
    showToast,
    supabaseConfigured,
    schemaReady,
    loadingStore,
  } = useStore();
  const { user } = useAuth();

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('Lahore');
  const [instructions, setInstructions] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cod');
  const [savedAddresses, setSavedAddresses] = useState<Address[]>([]);

  const [loyaltyConfig, setLoyaltyConfig] = useState<LoyaltySettings | null>(null);
  const [crmSummary, setCrmSummary] = useState<CustomerCrmSummary | null>(null);
  const [redeemEnabled, setRedeemEnabled] = useState(false);
  const [redeemPointsInput, setRedeemPointsInput] = useState(0);
  const [couponInput, setCouponInput] = useState('');
  const [couponMsg, setCouponMsg] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [placedOrder, setPlacedOrder] = useState<{ order: Order; items: OrderItem[] } | null>(null);
  const [paymentIntent, setPaymentIntent] = useState<PaymentIntentResponse | null>(null);
  const [paymentIntentError, setPaymentIntentError] = useState('');
  const [initializingPayment, setInitializingPayment] = useState(false);
  const [bankRefInput, setBankRefInput] = useState('');
  const [verifyingPayment, setVerifyingPayment] = useState(false);
  const [idempotencyKey] = useState(() =>
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `ord-${Date.now()}-${Math.random().toString(36).slice(2)}`
  );

  useEffect(() => {
    if (loadingStore || !supabaseConfigured || !schemaReady) return;
    apiFetch<LoyaltySettings>('/api/loyalty/config').then(setLoyaltyConfig).catch(() => {});
  }, [loadingStore, supabaseConfigured, schemaReady]);

  useEffect(() => {
    if (user) {
      setFullName((v) => v || user.name);
      setPhone((v) => v || user.phone);
      setEmail((v) => v || user.email);
      apiFetch<Address[]>('/api/auth/addresses')
        .then((addrs) => {
          const safeAddrs = Array.isArray(addrs) ? addrs : [];
          setSavedAddresses(safeAddrs);
          const def = safeAddrs.find((a) => a.is_default) || safeAddrs[0];
          if (def && !address) {
            setAddress(def.complete_address);
            setCity(def.city);
            if (def.delivery_instructions) setInstructions(def.delivery_instructions);
          }
        })
        .catch(() => {});
      apiFetch<CustomerCrmSummary>('/api/auth/crm-summary')
        .then(setCrmSummary)
        .catch(() => {});
    } else {
      setCrmSummary(null);
      setRedeemEnabled(false);
      setRedeemPointsInput(0);
    }
  }, [user]);

  useEffect(() => {
    if (selectedOrderType !== 'delivery' && paymentMethod === 'cod') {
      setPaymentMethod('cash_pickup');
    } else if (selectedOrderType === 'delivery' && paymentMethod === 'cash_pickup') {
      setPaymentMethod('cod');
    }
  }, [selectedOrderType, paymentMethod]);

  const availablePoints = crmSummary?.profile.loyalty_points ?? 0;
  const pointValue = loyaltyConfig?.point_redemption_value_pkr ?? 10;
  const minRedeem = loyaltyConfig?.min_redeem_points ?? 10;
  const maxRedeemPct = loyaltyConfig?.max_redeem_percent ?? 50;
  const postCouponSubtotal = Math.max(0, subtotal - discountAmount);
  const maxAllowedByCap = Math.floor(((postCouponSubtotal * maxRedeemPct) / 100) / pointValue);
  const maxRedeemablePoints = Math.min(availablePoints, maxAllowedByCap);
  const appliedRedeemPoints =
    redeemEnabled && user && maxRedeemablePoints >= minRedeem
      ? Math.max(minRedeem, Math.min(maxRedeemablePoints, redeemPointsInput || maxRedeemablePoints))
      : 0;
  const loyaltyDiscountAmount = appliedRedeemPoints * pointValue;
  const finalPayable = Math.max(0, totalAmount - loyaltyDiscountAmount);

  const handleApplyCoupon = async () => {
    if (!couponInput.trim()) return;
    setCouponMsg('');
    try {
      await applyCouponCode(couponInput.trim());
      setCouponInput('');
    } catch (err) {
      setCouponMsg(err instanceof Error ? err.message : 'Coupon invalid');
    }
  };

  const initializePaymentIntent = async (orderNumber: string, provider: PaymentMethod) => {
    if (!['jazzcash', 'easypaisa', 'card', 'bank_transfer'].includes(provider)) return;
    setPaymentIntentError('');
    setInitializingPayment(true);
    try {
      const intent = await apiFetch<PaymentIntentResponse>('/api/payments/create-intent', {
        method: 'POST',
        body: JSON.stringify({
          orderNumber,
          provider,
          idempotencyKey: `${orderNumber}-${provider}`,
        }),
      });
      setPaymentIntent(intent);
    } catch (err) {
      setPaymentIntentError(
        err instanceof Error
          ? err.message
          : 'Could not initialize payment gateway session. Please retry below.'
      );
    } finally {
      setInitializingPayment(false);
    }
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setPaymentIntentError('');
    setSubmitting(true);

    try {
      const result = await apiFetch<{ order: Order; items: OrderItem[] }>('/api/orders', {
        method: 'POST',
        body: JSON.stringify({
          idempotency_key: idempotencyKey,
          customer_name: fullName,
          customer_phone: phone,
          customer_email: email,
          delivery_address: address,
          city,
          special_instructions: instructions,
          order_type: selectedOrderType,
          payment_method: paymentMethod,
          coupon_code: appliedCoupon?.code || '',
          redeem_points: appliedRedeemPoints,
          items: cart.map((c) => ({
            product_id: c.product_id,
            variant_id: c.variant_id,
            quantity: c.quantity,
            spice_level: c.spice_level || '',
            customization_ids: c.customization_ids || [],
            special_instructions: c.special_instructions,
          })),
        }),
      });

      setPlacedOrder(result);
      clearCart();
      await initializePaymentIntent(result.order.order_number, paymentMethod);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to place order.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSandboxCallback = async (outcome: 'verified' | 'failed') => {
    if (!placedOrder || !paymentIntent || !paymentIntent.sandboxSignature) return;
    setVerifyingPayment(true);
    setError('');
    try {
      const res = await apiFetch<{ ok: boolean; payment_status: Order['payment_status'] }>(
        `/api/payments/callback/${paymentIntent.provider}`,
        {
          method: 'POST',
          body: JSON.stringify({
            sandboxMode: 'true',
            providerRef: paymentIntent.providerRef,
            amount: paymentIntent.amount,
            sandboxSignature: paymentIntent.sandboxSignature,
            outcome,
          }),
        }
      );
      setPlacedOrder((prev) =>
        prev
          ? {
              ...prev,
              order: { ...prev.order, payment_status: res.payment_status },
            }
          : null
      );
      showToast(
        res.ok
          ? 'Sandbox payment callback verified by backend.'
          : 'Sandbox payment marked as failed.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Payment callback verification failed.');
    } finally {
      setVerifyingPayment(false);
    }
  };

  const handleBankReferenceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!placedOrder || !bankRefInput.trim()) return;
    setVerifyingPayment(true);
    setError('');
    try {
      const res = await apiFetch<{ payment_status: Order['payment_status'] }>(
        '/api/payments/bank-reference',
        {
          method: 'POST',
          body: JSON.stringify({
            orderNumber: placedOrder.order.order_number,
            transactionRef: bankRefInput,
          }),
        }
      );
      setPlacedOrder((prev) =>
        prev
          ? { ...prev, order: { ...prev.order, payment_status: res.payment_status } }
          : null
      );
      showToast('Bank transfer reference submitted for verification.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit reference.');
    } finally {
      setVerifyingPayment(false);
    }
  };

  if (placedOrder) {
    const { order, items } = placedOrder;
    return (
      <div className="min-h-screen bg-[#FAF7F2] dark:bg-[#0B0B0B] py-12">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 space-y-6">
          <div className="p-8 rounded-2xl bg-white dark:bg-[#171717] border border-[#D4A64A]/50 dark:border-[#D4A64A]/40 shadow-sm space-y-6">
            <div className="flex items-start gap-4">
              <CheckCircle2 className="w-9 h-9 text-[#9A6B16] dark:text-[#D4A64A] shrink-0 mt-0.5" />
              <div>
                <p className="text-xs uppercase tracking-widest text-[#9A6B16] dark:text-[#D4A64A] font-semibold">
                  Order Placed
                </p>
                <h1 className="font-display text-3xl font-bold text-[#181411] dark:text-white mt-1">
                  Thank You, {order.customer_name}
                </h1>
                <p className="text-sm text-[#5C5147] dark:text-[#E7DCCB]/80 mt-1">
                  Order Number:{' '}
                  <span className="font-mono font-semibold text-[#181411] dark:text-white">
                    {order.order_number}
                  </span>
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 rounded-xl bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/10 text-sm">
              <div>
                <span className="text-xs text-[#73675B] dark:text-[#E7DCCB]/60 block">Order Status</span>
                <span className="font-semibold text-[#181411] dark:text-white">{order.order_status}</span>
              </div>
              <div>
                <span className="text-xs text-[#73675B] dark:text-[#E7DCCB]/60 block">Payment Status</span>
                <span className="font-semibold text-[#9A6B16] dark:text-[#D4A64A] capitalize">
                  {order.payment_status.replace('_', ' ')}
                </span>
              </div>
              <div>
                <span className="text-xs text-[#73675B] dark:text-[#E7DCCB]/60 block">Estimated Time</span>
                <span className="font-mono text-[#181411] dark:text-white tabular-nums">
                  {order.estimated_minutes} mins
                </span>
              </div>
            </div>

            {/* Online Payment Gateway / Bank Verification Panel */}
            {['jazzcash', 'easypaisa', 'card', 'bank_transfer'].includes(order.payment_method) &&
              order.payment_status !== 'Paid' &&
              !paymentIntent && (
                <div className="p-5 rounded-xl bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#B5121B]/40 space-y-3">
                  <p className="text-xs text-[#181411] dark:text-white font-semibold">
                    {initializingPayment
                      ? 'Connecting to payment verification service...'
                      : paymentIntentError || 'Payment session pending initialization.'}
                  </p>
                  {!initializingPayment && (
                    <button
                      type="button"
                      onClick={() => initializePaymentIntent(order.order_number, order.payment_method)}
                      className="px-4 py-2 rounded-lg bg-[#B5121B] hover:bg-[#710D16] text-white text-xs font-semibold"
                    >
                      Retry Payment Initialization
                    </button>
                  )}
                </div>
              )}
            {paymentIntent && order.payment_status !== 'Paid' && (
              <div className="p-5 rounded-xl bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#D4A64A]/40 dark:border-[#D4A64A]/30 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-semibold text-[#181411] dark:text-white">
                    <ShieldCheck className="w-4 h-4 text-[#9A6B16] dark:text-[#D4A64A]" />
                    <span>
                      {paymentIntent.provider.toUpperCase().replace('_', ' ')} Verification
                    </span>
                  </div>
                  <span className="text-xs font-mono text-[#9A6B16] dark:text-[#D4A64A] uppercase">
                    {paymentIntent.mode === 'sandbox' ? 'SANDBOX TEST MODE' : 'LIVE GATEWAY'}
                  </span>
                </div>

                <p className="text-xs text-[#5C5147] dark:text-[#E7DCCB]/80 leading-relaxed">
                  {paymentIntent.instructions}
                </p>

                {error && (
                  <p className="text-xs text-[#710D16] dark:text-white bg-[#B5121B]/10 dark:bg-[#710D16]/25 border border-[#B5121B]/30 p-2.5 rounded">
                    {error}
                  </p>
                )}

                {paymentIntent.provider === 'bank_transfer' && settings && (
                  <div className="space-y-3">
                    <div className="p-3 rounded-lg bg-white dark:bg-[#171717] border border-[#E5DEC9] dark:border-white/10 text-xs space-y-1 text-[#5C5147] dark:text-[#E7DCCB]">
                      <div>
                        <span className="text-[#73675B] dark:text-[#E7DCCB]/60">Bank:</span>{' '}
                        {settings.bank_name}
                      </div>
                      <div>
                        <span className="text-[#73675B] dark:text-[#E7DCCB]/60">Account Title:</span>{' '}
                        {settings.bank_account_title}
                      </div>
                      <div>
                        <span className="text-[#73675B] dark:text-[#E7DCCB]/60">IBAN:</span>{' '}
                        <span className="font-mono text-[#9A6B16] dark:text-[#D4A64A]">
                          {settings.bank_iban}
                        </span>
                      </div>
                    </div>
                    {order.payment_status !== 'Awaiting Verification' ? (
                      <form onSubmit={handleBankReferenceSubmit} className="flex gap-2">
                        <input
                          type="text"
                          required
                          value={bankRefInput}
                          onChange={(e) => setBankRefInput(e.target.value)}
                          placeholder="Enter Bank TID / Reference Number"
                          className="flex-1 px-3 py-2 rounded-lg bg-white dark:bg-[#171717] border border-[#E5DEC9] dark:border-white/10 text-xs text-[#181411] dark:text-white"
                        />
                        <button
                          type="submit"
                          disabled={verifyingPayment}
                          className="px-4 py-2 rounded-lg bg-[#D4A64A] text-[#0B0B0B] text-xs font-semibold"
                        >
                          Submit Reference
                        </button>
                      </form>
                    ) : (
                      <p className="text-xs text-[#9A6B16] dark:text-[#D4A64A]">
                        Reference submitted. Restaurant accounts will verify your transfer shortly.
                      </p>
                    )}
                  </div>
                )}

                {paymentIntent.mode === 'live' && paymentIntent.checkoutUrl && paymentIntent.formFields && (
                  <form action={paymentIntent.checkoutUrl} method="POST">
                    {Object.entries(paymentIntent.formFields).map(([k, v]) => (
                      <input key={k} type="hidden" name={k} value={v} />
                    ))}
                    <button
                      type="submit"
                      className="px-5 py-2.5 rounded-lg bg-[#B5121B] hover:bg-[#710D16] text-white text-xs font-semibold"
                    >
                      Proceed to {paymentIntent.provider.toUpperCase()} Hosted Checkout
                    </button>
                  </form>
                )}

                {paymentIntent.mode === 'sandbox' &&
                  ['jazzcash', 'easypaisa', 'card'].includes(paymentIntent.provider) && (
                    <div className="flex flex-wrap gap-2.5 pt-1">
                      <button
                        type="button"
                        disabled={verifyingPayment}
                        onClick={() => handleSandboxCallback('verified')}
                        className="px-4 py-2 rounded-lg bg-[#D4A64A] hover:bg-[#c19338] text-[#0B0B0B] text-xs font-semibold"
                      >
                        Simulate Signed Gateway Success Callback
                      </button>
                      <button
                        type="button"
                        disabled={verifyingPayment}
                        onClick={() => handleSandboxCallback('failed')}
                        className="px-4 py-2 rounded-lg bg-white dark:bg-[#171717] border border-[#E5DEC9] dark:border-white/15 text-[#5C5147] dark:text-[#E7DCCB] text-xs font-semibold"
                      >
                        Simulate Failed Callback
                      </button>
                    </div>
                  )}
              </div>
            )}

            <div className="space-y-2 border-t border-[#E5DEC9] dark:border-white/10 pt-4">
              <h3 className="text-sm font-semibold text-[#181411] dark:text-white">Order Items</h3>
              {items.map((item) => (
                <div
                  key={item.id}
                  className="flex justify-between text-xs text-[#5C5147] dark:text-[#E7DCCB]/85 py-1 gap-3"
                >
                  <div>
                    <span className="font-medium text-[#181411] dark:text-white">
                      {item.quantity} × {item.product_name} ({item.selected_variant})
                    </span>
                    {item.special_instructions && (
                      <div className="text-[11px] text-[#73675B] dark:text-[#E7DCCB]/60 mt-0.5">
                        {item.special_instructions}
                      </div>
                    )}
                  </div>
                  <span className="font-mono tabular-nums text-[#181411] dark:text-white shrink-0">
                    {formatPKR(item.total_price)}
                  </span>
                </div>
              ))}
              {order.discount_amount > 0 && (
                <div className="flex justify-between text-xs text-[#9A6B16] dark:text-[#D4A64A] pt-1">
                  <span>Coupon ({order.coupon_code})</span>
                  <span className="font-mono tabular-nums">-{formatPKR(order.discount_amount)}</span>
                </div>
              )}
              {(order.loyalty_discount_amount ?? 0) > 0 && (
                <div className="flex justify-between text-xs text-[#9A6B16] dark:text-[#D4A64A]">
                  <span>Loyalty Points Redeemed ({order.loyalty_points_redeemed} pts)</span>
                  <span className="font-mono tabular-nums">
                    -{formatPKR(order.loyalty_discount_amount ?? 0)}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-sm font-semibold text-[#181411] dark:text-white pt-2 border-t border-[#E5DEC9] dark:border-white/10">
                <span>Total</span>
                <span className="font-mono text-[#9A6B16] dark:text-[#D4A64A] tabular-nums">
                  {formatPKR(order.total_amount)}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap gap-3 pt-2">
              <Link
                to={`/track?order=${encodeURIComponent(order.order_number)}&phone=${encodeURIComponent(
                  order.customer_phone
                )}`}
                className="px-6 py-3 rounded-lg bg-[#B5121B] hover:bg-[#710D16] text-white text-xs font-semibold"
              >
                Track Order Live
              </Link>
              <Link
                to="/menu"
                className="px-6 py-3 rounded-lg bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/15 text-[#5C5147] dark:text-[#E7DCCB] hover:border-[#D4A64A] text-xs font-semibold"
              >
                Back to Menu
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (cart.length === 0) {
    return (
      <div className="min-h-screen bg-[#FAF7F2] dark:bg-[#0B0B0B] py-20 px-4 text-center space-y-4">
        <h1 className="font-display text-3xl font-bold text-[#181411] dark:text-white">
          No Items to Checkout
        </h1>
        <p className="text-sm text-[#5C5147] dark:text-[#E7DCCB]/75">
          Add dishes to your cart before proceeding to checkout.
        </p>
        <Link
          to="/menu"
          className="inline-block px-6 py-3 rounded-lg bg-[#B5121B] hover:bg-[#710D16] text-white text-sm font-semibold"
        >
          Explore Menu
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAF7F2] dark:bg-[#0B0B0B] py-12">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-8">
        <div className="border-b border-[#E5DEC9] dark:border-white/10 pb-6">
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#181411] dark:text-white">
            Checkout
          </h1>
          <p className="text-sm text-[#5C5147] dark:text-[#E7DCCB]/75 mt-1">
            Secure order placement with server-verified pricing and Pakistani payment gateways.
          </p>
        </div>

        <form onSubmit={handlePlaceOrder} className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
          <div className="lg:col-span-2 space-y-6">
            {error && (
              <div className="p-4 rounded-xl bg-[#B5121B]/10 dark:bg-[#710D16]/40 border border-[#B5121B] text-sm text-[#710D16] dark:text-white">
                {error}
              </div>
            )}

            {/* Order Type */}
            <div className="p-6 rounded-2xl bg-white dark:bg-[#171717] border border-[#E5DEC9] dark:border-white/10 shadow-sm space-y-4">
              <h2 className="font-display text-xl font-semibold text-[#181411] dark:text-white">
                1. Service Type
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <button
                  type="button"
                  onClick={() => setSelectedOrderType('delivery')}
                  className={`p-3.5 rounded-xl border text-left transition-colors ${
                    selectedOrderType === 'delivery'
                      ? 'bg-[#B5121B]/10 dark:bg-[#710D16]/40 border-[#9A6B16] dark:border-[#D4A64A] text-[#181411] dark:text-white'
                      : 'bg-[#FAF7F2] dark:bg-[#0B0B0B] border-[#E5DEC9] dark:border-white/10 text-[#5C5147] dark:text-[#E7DCCB]/80'
                  }`}
                >
                  <div className="text-sm font-semibold">Home Delivery</div>
                  <div className="text-xs text-[#73675B] dark:text-[#E7DCCB]/60 mt-0.5">
                    To your doorstep
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedOrderType('pickup')}
                  className={`p-3.5 rounded-xl border text-left transition-colors ${
                    selectedOrderType === 'pickup'
                      ? 'bg-[#B5121B]/10 dark:bg-[#710D16]/40 border-[#9A6B16] dark:border-[#D4A64A] text-[#181411] dark:text-white'
                      : 'bg-[#FAF7F2] dark:bg-[#0B0B0B] border-[#E5DEC9] dark:border-white/10 text-[#5C5147] dark:text-[#E7DCCB]/80'
                  }`}
                >
                  <div className="text-sm font-semibold">Restaurant Pickup</div>
                  <div className="text-xs text-[#73675B] dark:text-[#E7DCCB]/60 mt-0.5">
                    Collect at counter
                  </div>
                </button>
                {settings?.dine_in_enabled && (
                  <button
                    type="button"
                    onClick={() => setSelectedOrderType('dine_in')}
                    className={`p-3.5 rounded-xl border text-left transition-colors ${
                      selectedOrderType === 'dine_in'
                        ? 'bg-[#B5121B]/10 dark:bg-[#710D16]/40 border-[#9A6B16] dark:border-[#D4A64A] text-[#181411] dark:text-white'
                        : 'bg-[#FAF7F2] dark:bg-[#0B0B0B] border-[#E5DEC9] dark:border-white/10 text-[#5C5147] dark:text-[#E7DCCB]/80'
                    }`}
                  >
                    <div className="text-sm font-semibold">Dine-In</div>
                    <div className="text-xs text-[#73675B] dark:text-[#E7DCCB]/60 mt-0.5">
                      Served fresh at table
                    </div>
                  </button>
                )}
              </div>
            </div>

            {/* Customer Details */}
            <div className="p-6 rounded-2xl bg-white dark:bg-[#171717] border border-[#E5DEC9] dark:border-white/10 shadow-sm space-y-4">
              <h2 className="font-display text-xl font-semibold text-[#181411] dark:text-white">
                2. Customer Information
              </h2>

              {savedAddresses.length > 0 && selectedOrderType === 'delivery' && (
                <div>
                  <label className="block text-xs font-semibold text-[#9A6B16] dark:text-[#D4A64A] mb-1.5">
                    Saved Addresses
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {savedAddresses.map((a) => (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => {
                          setAddress(a.complete_address);
                          setCity(a.city);
                          if (a.delivery_instructions) setInstructions(a.delivery_instructions);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/15 hover:border-[#9A6B16] dark:hover:border-[#D4A64A] text-xs text-[#5C5147] dark:text-[#E7DCCB]"
                      >
                        {a.address_title}: {a.complete_address}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#5C5147] dark:text-[#E7DCCB] mb-1.5">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Muhammad Bilal"
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/10 text-sm text-[#181411] dark:text-white focus:outline-none focus:border-[#D4A64A]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#5C5147] dark:text-[#E7DCCB] mb-1.5">
                    Phone Number *
                  </label>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+92 300 1234567"
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/10 text-sm text-[#181411] dark:text-white focus:outline-none focus:border-[#D4A64A]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#5C5147] dark:text-[#E7DCCB] mb-1.5">
                    Email Address
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/10 text-sm text-[#181411] dark:text-white focus:outline-none focus:border-[#D4A64A]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#5C5147] dark:text-[#E7DCCB] mb-1.5">
                    City *
                  </label>
                  <input
                    type="text"
                    required
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/10 text-sm text-[#181411] dark:text-white focus:outline-none focus:border-[#D4A64A]"
                  />
                </div>
              </div>

              {selectedOrderType === 'delivery' && (
                <div>
                  <label className="block text-xs font-semibold text-[#5C5147] dark:text-[#E7DCCB] mb-1.5">
                    Delivery Address *
                  </label>
                  <input
                    type="text"
                    required
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="House / Flat No, Street, Block, Sector / Area"
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/10 text-sm text-[#181411] dark:text-white focus:outline-none focus:border-[#D4A64A]"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#5C5147] dark:text-[#E7DCCB] mb-1.5">
                  Delivery / Kitchen Instructions
                </label>
                <input
                  type="text"
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  placeholder="Ring doorbell, landmark, or spice preference"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/10 text-sm text-[#181411] dark:text-white focus:outline-none focus:border-[#D4A64A]"
                />
              </div>
            </div>

            {/* Payment Method */}
            <div className="p-6 rounded-2xl bg-white dark:bg-[#171717] border border-[#E5DEC9] dark:border-white/10 shadow-sm space-y-4">
              <h2 className="font-display text-xl font-semibold text-[#181411] dark:text-white">
                3. Payment Method
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {selectedOrderType === 'delivery' ? (
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('cod')}
                    className={`p-3.5 rounded-xl border text-left flex items-start gap-3 transition-colors ${
                      paymentMethod === 'cod'
                        ? 'bg-[#B5121B]/10 dark:bg-[#710D16]/40 border-[#9A6B16] dark:border-[#D4A64A] text-[#181411] dark:text-white'
                        : 'bg-[#FAF7F2] dark:bg-[#0B0B0B] border-[#E5DEC9] dark:border-white/10 text-[#5C5147] dark:text-[#E7DCCB]/80'
                    }`}
                  >
                    <Truck className="w-5 h-5 text-[#9A6B16] dark:text-[#D4A64A] shrink-0 mt-0.5" />
                    <div>
                      <div className="text-sm font-semibold">Cash on Delivery</div>
                      <div className="text-xs text-[#73675B] dark:text-[#E7DCCB]/60">
                        Pay rider in PKR upon arrival
                      </div>
                    </div>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('cash_pickup')}
                    className={`p-3.5 rounded-xl border text-left flex items-start gap-3 transition-colors ${
                      paymentMethod === 'cash_pickup'
                        ? 'bg-[#B5121B]/10 dark:bg-[#710D16]/40 border-[#9A6B16] dark:border-[#D4A64A] text-[#181411] dark:text-white'
                        : 'bg-[#FAF7F2] dark:bg-[#0B0B0B] border-[#E5DEC9] dark:border-white/10 text-[#5C5147] dark:text-[#E7DCCB]/80'
                    }`}
                  >
                    <Truck className="w-5 h-5 text-[#9A6B16] dark:text-[#D4A64A] shrink-0 mt-0.5" />
                    <div>
                      <div className="text-sm font-semibold">Cash at Restaurant</div>
                      <div className="text-xs text-[#73675B] dark:text-[#E7DCCB]/60">
                        Pay at counter on pickup/dine-in
                      </div>
                    </div>
                  </button>
                )}

                {settings?.jazzcash_enabled && (
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('jazzcash')}
                    className={`p-3.5 rounded-xl border text-left flex items-start gap-3 transition-colors ${
                      paymentMethod === 'jazzcash'
                        ? 'bg-[#B5121B]/10 dark:bg-[#710D16]/40 border-[#9A6B16] dark:border-[#D4A64A] text-[#181411] dark:text-white'
                        : 'bg-[#FAF7F2] dark:bg-[#0B0B0B] border-[#E5DEC9] dark:border-white/10 text-[#5C5147] dark:text-[#E7DCCB]/80'
                    }`}
                  >
                    <Smartphone className="w-5 h-5 text-[#9A6B16] dark:text-[#D4A64A] shrink-0 mt-0.5" />
                    <div>
                      <div className="text-sm font-semibold flex items-center gap-2">
                        <span>JazzCash</span>
                        <span className="text-[10px] font-mono text-[#9A6B16] dark:text-[#D4A64A] uppercase">
                          {settings.gateways?.find((g) => g.provider === 'jazzcash')?.mode === 'live'
                            ? 'Live'
                            : 'Sandbox'}
                        </span>
                      </div>
                      <div className="text-xs text-[#73675B] dark:text-[#E7DCCB]/60">
                        Mobile Wallet / Gateway
                      </div>
                    </div>
                  </button>
                )}

                {settings?.easypaisa_enabled && (
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('easypaisa')}
                    className={`p-3.5 rounded-xl border text-left flex items-start gap-3 transition-colors ${
                      paymentMethod === 'easypaisa'
                        ? 'bg-[#B5121B]/10 dark:bg-[#710D16]/40 border-[#9A6B16] dark:border-[#D4A64A] text-[#181411] dark:text-white'
                        : 'bg-[#FAF7F2] dark:bg-[#0B0B0B] border-[#E5DEC9] dark:border-white/10 text-[#5C5147] dark:text-[#E7DCCB]/80'
                    }`}
                  >
                    <Smartphone className="w-5 h-5 text-[#9A6B16] dark:text-[#D4A64A] shrink-0 mt-0.5" />
                    <div>
                      <div className="text-sm font-semibold flex items-center gap-2">
                        <span>EasyPaisa</span>
                        <span className="text-[10px] font-mono text-[#9A6B16] dark:text-[#D4A64A] uppercase">
                          {settings.gateways?.find((g) => g.provider === 'easypaisa')?.mode === 'live'
                            ? 'Live'
                            : 'Sandbox'}
                        </span>
                      </div>
                      <div className="text-xs text-[#73675B] dark:text-[#E7DCCB]/60">
                        Digital Wallet / Gateway
                      </div>
                    </div>
                  </button>
                )}

                {settings?.bank_transfer_enabled && (
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('bank_transfer')}
                    className={`p-3.5 rounded-xl border text-left flex items-start gap-3 transition-colors ${
                      paymentMethod === 'bank_transfer'
                        ? 'bg-[#B5121B]/10 dark:bg-[#710D16]/40 border-[#9A6B16] dark:border-[#D4A64A] text-[#181411] dark:text-white'
                        : 'bg-[#FAF7F2] dark:bg-[#0B0B0B] border-[#E5DEC9] dark:border-white/10 text-[#5C5147] dark:text-[#E7DCCB]/80'
                    }`}
                  >
                    <Landmark className="w-5 h-5 text-[#9A6B16] dark:text-[#D4A64A] shrink-0 mt-0.5" />
                    <div>
                      <div className="text-sm font-semibold">Bank Transfer (IBAN)</div>
                      <div className="text-xs text-[#73675B] dark:text-[#E7DCCB]/60">
                        Direct bank transfer reference
                      </div>
                    </div>
                  </button>
                )}

                {settings?.card_enabled && (
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('card')}
                    className={`p-3.5 rounded-xl border text-left flex items-start gap-3 transition-colors ${
                      paymentMethod === 'card'
                        ? 'bg-[#B5121B]/10 dark:bg-[#710D16]/40 border-[#9A6B16] dark:border-[#D4A64A] text-[#181411] dark:text-white'
                        : 'bg-[#FAF7F2] dark:bg-[#0B0B0B] border-[#E5DEC9] dark:border-white/10 text-[#5C5147] dark:text-[#E7DCCB]/80'
                    }`}
                  >
                    <CreditCard className="w-5 h-5 text-[#9A6B16] dark:text-[#D4A64A] shrink-0 mt-0.5" />
                    <div>
                      <div className="text-sm font-semibold flex items-center gap-2">
                        <span>Visa / Mastercard</span>
                        <span className="text-[10px] font-mono text-[#9A6B16] dark:text-[#D4A64A] uppercase">
                          {settings.gateways?.find((g) => g.provider === 'card')?.mode === 'live'
                            ? 'Live'
                            : 'Sandbox'}
                        </span>
                      </div>
                      <div className="text-xs text-[#73675B] dark:text-[#E7DCCB]/60">
                        Hosted PayFast card gateway
                      </div>
                    </div>
                  </button>
                )}
              </div>
              <p className="text-xs text-[#73675B] dark:text-[#E7DCCB]/60">
                We never store card numbers or CVV credentials. Online payments are verified strictly via backend gateway callbacks.
              </p>
            </div>
          </div>

          {/* Summary Sidebar */}
          <div className="p-6 rounded-2xl bg-white dark:bg-[#171717] border border-[#E5DEC9] dark:border-white/10 shadow-sm space-y-4">
            <h2 className="font-display text-xl font-semibold text-[#181411] dark:text-white">
              Order Summary
            </h2>
            <div className="space-y-3 max-h-64 overflow-y-auto pr-1">
              {cart.map((item) => (
                <div
                  key={item.key}
                  className="flex justify-between text-xs text-[#5C5147] dark:text-[#E7DCCB]/85 gap-2"
                >
                  <div className="min-w-0">
                    <span className="font-medium text-[#181411] dark:text-white">
                      {item.quantity} × {item.name} ({item.variant_label})
                    </span>
                    {item.spice_level && item.spice_level !== 'none' && (
                      <div className="text-[11px] text-[#9A6B16] dark:text-[#D4A64A]">
                        Spice: {item.spice_level.replace('_', ' ')}
                      </div>
                    )}
                    {item.customization_labels && item.customization_labels.length > 0 && (
                      <div className="text-[11px] text-[#73675B] dark:text-[#E7DCCB]/60">
                        Add-ons: {item.customization_labels.join(', ')}
                      </div>
                    )}
                    {item.special_instructions && (
                      <div className="text-[11px] italic text-[#73675B] dark:text-[#E7DCCB]/55 truncate">
                        {item.special_instructions}
                      </div>
                    )}
                  </div>
                  <span className="font-mono tabular-nums shrink-0 text-[#181411] dark:text-white font-semibold">
                    {formatPKR(item.unit_price * item.quantity)}
                  </span>
                </div>
              ))}
            </div>

            {/* Promo Coupon */}
            <div className="pt-3 border-t border-[#E5DEC9] dark:border-white/10 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#5C5147] dark:text-[#E7DCCB]">
                <Tag className="w-3.5 h-3.5 text-[#9A6B16] dark:text-[#D4A64A]" /> Promo / VIP Code
              </div>
              {appliedCoupon ? (
                <div className="flex items-center justify-between text-xs bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#D4A64A]/50 dark:border-[#D4A64A]/40 px-3 py-2 rounded-lg">
                  <span className="font-mono text-[#9A6B16] dark:text-[#D4A64A] font-semibold">
                    {appliedCoupon.code} applied
                  </span>
                  <button
                    type="button"
                    onClick={removeCoupon}
                    className="text-[#73675B] dark:text-white/60 hover:text-[#181411] dark:hover:text-white"
                  >
                    Remove
                  </button>
                </div>
              ) : (
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value)}
                    placeholder="Enter coupon code"
                    className="flex-1 px-3 py-2 rounded-lg bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/10 text-xs text-[#181411] dark:text-white uppercase"
                  />
                  <button
                    type="button"
                    onClick={handleApplyCoupon}
                    className="px-3.5 py-2 rounded-lg bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/15 hover:border-[#9A6B16] dark:hover:border-[#D4A64A] text-xs font-semibold text-[#181411] dark:text-white shrink-0"
                  >
                    Apply
                  </button>
                </div>
              )}
              {couponMsg && <p className="text-[11px] text-[#B5121B]">{couponMsg}</p>}
            </div>

            {/* Loyalty Points Redemption */}
            {user && crmSummary && (
              <div className="pt-3 border-t border-[#E5DEC9] dark:border-white/10 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-1.5 font-semibold text-[#9A6B16] dark:text-[#D4A64A]">
                    <Award className="w-3.5 h-3.5" /> Loyalty Rewards ({crmSummary.profile.membership_level})
                  </span>
                  <span className="font-mono text-[#181411] dark:text-white tabular-nums">
                    {availablePoints} pts
                  </span>
                </div>
                {maxRedeemablePoints >= minRedeem ? (
                  <div className="p-3 rounded-lg bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/10 space-y-2">
                    <label className="flex items-center justify-between gap-2 text-xs text-[#5C5147] dark:text-[#E7DCCB] cursor-pointer">
                      <span>Redeem points (Rs. {pointValue}/pt)</span>
                      <input
                        type="checkbox"
                        checked={redeemEnabled}
                        onChange={(e) => {
                          setRedeemEnabled(e.target.checked);
                          if (e.target.checked && redeemPointsInput < minRedeem) {
                            setRedeemPointsInput(maxRedeemablePoints);
                          }
                        }}
                        className="accent-[#D4A64A]"
                      />
                    </label>
                    {redeemEnabled && (
                      <div className="flex items-center gap-2 pt-1">
                        <input
                          type="number"
                          min={minRedeem}
                          max={maxRedeemablePoints}
                          value={redeemPointsInput}
                          onChange={(e) => setRedeemPointsInput(Number(e.target.value))}
                          className="w-24 px-2.5 py-1.5 rounded bg-white dark:bg-[#171717] border border-[#E5DEC9] dark:border-white/10 text-xs font-mono text-[#181411] dark:text-white tabular-nums"
                        />
                        <span className="text-[11px] text-[#9A6B16] dark:text-[#D4A64A] font-mono tabular-nums">
                          = -{formatPKR(loyaltyDiscountAmount)}
                        </span>
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="text-[11px] text-[#73675B] dark:text-[#E7DCCB]/60">
                    Earn {loyaltyConfig?.points_per_100_pkr ?? 1} pt per Rs. 100 on delivered orders (min {minRedeem} pts to redeem).
                  </p>
                )}
              </div>
            )}

            <div className="space-y-2 pt-3 border-t border-[#E5DEC9] dark:border-white/10 text-sm">
              <div className="flex justify-between text-[#5C5147] dark:text-[#E7DCCB]/80">
                <span>Subtotal</span>
                <span className="font-mono tabular-nums">{formatPKR(subtotal)}</span>
              </div>
              {discountAmount > 0 && (
                <div className="flex justify-between text-[#9A6B16] dark:text-[#D4A64A]">
                  <span>Coupon ({appliedCoupon?.code})</span>
                  <span className="font-mono tabular-nums">-{formatPKR(discountAmount)}</span>
                </div>
              )}
              {loyaltyDiscountAmount > 0 && (
                <div className="flex justify-between text-[#9A6B16] dark:text-[#D4A64A]">
                  <span>Loyalty ({appliedRedeemPoints} pts)</span>
                  <span className="font-mono tabular-nums">-{formatPKR(loyaltyDiscountAmount)}</span>
                </div>
              )}
              <div className="flex justify-between text-[#5C5147] dark:text-[#E7DCCB]/80">
                <span>Delivery Fee</span>
                <span className="font-mono tabular-nums">
                  {deliveryFee === 0 ? 'Free' : formatPKR(deliveryFee)}
                </span>
              </div>
              <div className="flex justify-between text-base font-bold text-[#181411] dark:text-white pt-2 border-t border-[#E5DEC9] dark:border-white/10">
                <span>Total Payable</span>
                <span className="font-mono text-[#9A6B16] dark:text-[#D4A64A] tabular-nums">
                  {formatPKR(finalPayable)}
                </span>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3.5 rounded-lg bg-[#B5121B] hover:bg-[#710D16] disabled:opacity-60 text-white text-sm font-semibold transition-colors"
            >
              {submitting ? 'Placing Order...' : `Place Order · ${formatPKR(finalPayable)}`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
