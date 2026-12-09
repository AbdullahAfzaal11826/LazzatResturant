import { CheckCircle2, Search, XCircle } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { DishImage } from '../components/DishImage';
import { apiFetch, formatPKR } from '../lib/api';
import { getSupabaseClient, onSupabaseClientReady } from '../lib/supabase';
import type { Order, OrderItem, OrderStatus } from '../types';

const STATUS_STEPS: OrderStatus[] = [
  'Pending',
  'Confirmed',
  'Preparing',
  'Ready',
  'Out for Delivery',
  'Delivered',
];

export function OrderTrackingPage() {
  const [searchParams] = useSearchParams();
  const [orderNumber, setOrderNumber] = useState(searchParams.get('order') || '');
  const [phone, setPhone] = useState(searchParams.get('phone') || '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{
    order: Order;
    items: OrderItem[];
  } | null>(null);

  const performLookup = useCallback(async (ord: string, ph: string, silent = false) => {
    if (!ord.trim()) return;
    if (!silent) {
      setLoading(true);
      setError('');
    }
    try {
      const data = await apiFetch<{ order: Order; items: OrderItem[] }>(
        `/api/orders/track?orderNumber=${encodeURIComponent(ord.trim())}&phone=${encodeURIComponent(
          ph.trim()
        )}`
      );
      setResult(data);
    } catch (err) {
      if (!silent) {
        setResult(null);
        setError(err instanceof Error ? err.message : 'Unable to locate order.');
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const ord = searchParams.get('order');
    const ph = searchParams.get('phone') || '';
    if (ord) {
      performLookup(ord, ph);
    }
  }, [searchParams, performLookup]);

  useEffect(() => {
    const orderId = result?.order.id;
    const trackedNum = result?.order.order_number;
    const trackedPhone = phone || result?.order.customer_phone || '';
    if (!orderId || !trackedNum) return;

    let activeChannel: ReturnType<NonNullable<ReturnType<typeof getSupabaseClient>>['channel']> | null = null;
    let activeClient = getSupabaseClient();

    const attach = (client: ReturnType<typeof getSupabaseClient>) => {
      if (!client) return;
      if (activeChannel && activeClient) {
        activeClient.removeChannel(activeChannel);
      }
      activeClient = client;
      activeChannel = client
        .channel(`track-order-${orderId}`)
        .on(
          'postgres_changes',
          { event: 'UPDATE', schema: 'public', table: 'orders', filter: `id=eq.${orderId}` },
          (payload) => {
            const updated = payload.new as Partial<Order> | undefined;
            if (!updated) return;
            setResult((prev) =>
              prev
                ? {
                    ...prev,
                    order: {
                      ...prev.order,
                      order_status: (updated.order_status as OrderStatus) ?? prev.order.order_status,
                      payment_status: updated.payment_status ?? prev.order.payment_status,
                      estimated_minutes: updated.estimated_minutes ?? prev.order.estimated_minutes,
                    },
                  }
                : prev
            );
          }
        )
        .subscribe();
    };

    if (activeClient) attach(activeClient);
    const unsubReady = onSupabaseClientReady((client) => attach(client));

    // Silent polling fallback every 15s while order is in progress
    const terminal =
      result?.order.order_status === 'Delivered' || result?.order.order_status === 'Cancelled';
    const interval = !terminal
      ? window.setInterval(() => {
          performLookup(trackedNum, trackedPhone, true);
        }, 15000)
      : undefined;

    return () => {
      unsubReady();
      if (interval) window.clearInterval(interval);
      if (activeChannel && activeClient) {
        activeClient.removeChannel(activeChannel);
      }
    };
  }, [result?.order.id, result?.order.order_number, result?.order.order_status, result?.order.customer_phone, phone, performLookup]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    performLookup(orderNumber, phone);
  };

  const currentIdx = result ? STATUS_STEPS.indexOf(result.order.order_status) : -1;

  return (
    <div className="min-h-screen bg-[#FAF7F2] dark:bg-[#0B0B0B] py-12 transition-colors">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 space-y-10">
        <div className="border-b border-[#E5DEC9] dark:border-white/10 pb-8 space-y-2">
          <p className="text-xs font-medium tracking-widest text-[#9A6B16] dark:text-[#D4A64A] uppercase">
            Live Order Status
          </p>
          <h1 className="font-display text-3xl sm:text-5xl font-bold text-[#181411] dark:text-white">
            Track Your Order
          </h1>
          <p className="text-sm text-[#5C5147] dark:text-[#E7DCCB]/80">
            Enter your Order Number and registered phone number to view real-time kitchen & delivery updates.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="p-6 rounded-2xl bg-white dark:bg-[#171717] border border-[#E5DEC9] dark:border-white/10 grid grid-cols-1 sm:grid-cols-3 gap-4 items-end"
        >
          <div>
            <label className="block text-xs font-semibold text-[#5C5147] dark:text-[#E7DCCB] mb-1.5">
              Order Number *
            </label>
            <input
              type="text"
              required
              value={orderNumber}
              onChange={(e) => setOrderNumber(e.target.value)}
              placeholder="e.g. LZT-2611-A1B2"
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/10 text-sm font-mono text-[#181411] dark:text-white uppercase"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#5C5147] dark:text-[#E7DCCB] mb-1.5">
              Phone Number
            </label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+92 300 1234567"
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/10 text-sm text-[#181411] dark:text-white"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="py-2.5 px-5 rounded-lg bg-[#B5121B] hover:bg-[#710D16] text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
          >
            <Search className="w-4 h-4" />
            {loading ? 'Searching...' : 'Track Order'}
          </button>
        </form>

        {error && (
          <div className="p-4 rounded-xl bg-[#B5121B]/10 dark:bg-[#710D16]/40 border border-[#B5121B] text-sm text-[#B5121B] dark:text-white">
            {error}
          </div>
        )}

        {result && (
          <div className="p-6 sm:p-8 rounded-2xl bg-white dark:bg-[#171717] border border-[#E5DEC9] dark:border-white/10 space-y-8">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E5DEC9] dark:border-white/10 pb-5">
              <div>
                <p className="text-xs text-[#73675B] dark:text-[#E7DCCB]/60">Order Number</p>
                <h2 className="font-mono text-2xl font-bold text-[#9A6B16] dark:text-[#D4A64A]">
                  {result.order.order_number}
                </h2>
              </div>
              <div className="flex flex-wrap gap-6 text-sm">
                <div>
                  <span className="text-xs text-[#73675B] dark:text-[#E7DCCB]/60 block">Payment</span>
                  <span className="font-semibold text-[#181411] dark:text-white capitalize">
                    {result.order.payment_method.replace('_', ' ')} ({result.order.payment_status.replace('_', ' ')})
                  </span>
                </div>
                <div>
                  <span className="text-xs text-[#73675B] dark:text-[#E7DCCB]/60 block">Est. Time</span>
                  <span className="font-mono text-[#181411] dark:text-white tabular-nums">
                    {result.order.estimated_minutes} mins
                  </span>
                </div>
              </div>
            </div>

            {result.order.order_status === 'Cancelled' ? (
              <div className="p-5 rounded-xl bg-[#B5121B]/10 dark:bg-[#710D16]/30 border border-[#B5121B] flex items-center gap-3 text-[#181411] dark:text-white">
                <XCircle className="w-6 h-6 text-[#B5121B] shrink-0" />
                <div>
                  <h3 className="font-semibold">Order Cancelled</h3>
                  <p className="text-xs text-[#5C5147] dark:text-[#E7DCCB]/80">
                    This order has been cancelled. Contact hospitality desk if you need assistance.
                  </p>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                {STATUS_STEPS.map((step, idx) => {
                  const completed = idx <= currentIdx;
                  const active = idx === currentIdx;
                  return (
                    <div
                      key={step}
                      className={`p-3.5 rounded-xl border transition-colors ${
                        active
                          ? 'bg-[#B5121B]/10 dark:bg-[#710D16]/40 border-[#9A6B16] dark:border-[#D4A64A] text-[#181411] dark:text-white'
                          : completed
                          ? 'bg-[#FAF7F2] dark:bg-[#0B0B0B] border-[#9A6B16]/40 dark:border-[#D4A64A]/40 text-[#9A6B16] dark:text-[#D4A64A]'
                          : 'bg-[#FAF7F2] dark:bg-[#0B0B0B] border-[#E5DEC9] dark:border-white/10 text-[#73675B]/50 dark:text-[#E7DCCB]/40'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <span className="font-mono text-xs tabular-nums">0{idx + 1}</span>
                        {completed && (
                          <CheckCircle2 className="w-4 h-4 text-[#9A6B16] dark:text-[#D4A64A]" />
                        )}
                      </div>
                      <div className="text-xs font-semibold leading-snug">{step}</div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="space-y-3 border-t border-[#E5DEC9] dark:border-white/10 pt-5">
              <h3 className="font-display text-lg font-semibold text-[#181411] dark:text-white">
                Order Details
              </h3>
              <div className="space-y-2.5">
                {result.items.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 text-sm text-[#5C5147] dark:text-[#E7DCCB]/85 py-2 border-b border-[#E5DEC9]/60 dark:border-white/5"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <DishImage
                        src={item.image_url}
                        alt={item.product_name}
                        className="w-12 h-12 rounded-lg object-cover shrink-0 border border-[#E5DEC9] dark:border-white/10"
                      />
                      <div className="min-w-0">
                        <div className="text-[#181411] dark:text-white font-medium truncate">
                          {item.quantity} × {item.product_name}
                        </div>
                        <div className="text-xs text-[#73675B] dark:text-[#E7DCCB]/60">
                          {item.selected_variant}
                          {item.special_instructions ? ` · ${item.special_instructions}` : ''}
                        </div>
                      </div>
                    </div>
                    <span className="font-mono tabular-nums shrink-0 text-[#181411] dark:text-white">
                      {formatPKR(item.total_price)}
                    </span>
                  </div>
                ))}
              </div>
              <div className="flex justify-between text-base font-bold text-[#181411] dark:text-white pt-2">
                <span>Total</span>
                <span className="font-mono text-[#9A6B16] dark:text-[#D4A64A] tabular-nums">
                  {formatPKR(result.order.total_amount)}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
