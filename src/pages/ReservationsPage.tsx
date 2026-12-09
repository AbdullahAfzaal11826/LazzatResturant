import { Calendar, CheckCircle2, Clock, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { DishImage } from '../components/DishImage';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import { apiFetch } from '../lib/api';
import type { Reservation } from '../types';

interface SlotInfo {
  time: string;
  available: boolean;
  reason: string;
}

export function ReservationsPage() {
  const { user } = useAuth();
  const { supabaseConfigured, schemaReady, loadingStore } = useStore();
  const today = new Date().toISOString().slice(0, 10);

  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [date, setDate] = useState(today);
  const [time, setTime] = useState('07:00 PM');
  const [guests, setGuests] = useState(4);
  const [specialRequests, setSpecialRequests] = useState('');

  const [slots, setSlots] = useState<SlotInfo[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [confirmed, setConfirmed] = useState<Reservation | null>(null);

  useEffect(() => {
    if (user) {
      setCustomerName((prev) => prev || user.name);
      setPhone((prev) => prev || user.phone);
      setEmail((prev) => prev || user.email);
    }
  }, [user]);

  useEffect(() => {
    if (!date || loadingStore) return;
    if (!supabaseConfigured || !schemaReady) {
      setSlots([]);
      return;
    }
    apiFetch<{ slots: SlotInfo[] }>(`/api/reservations/availability?date=${encodeURIComponent(date)}`)
      .then((res) => {
        const nextSlots = Array.isArray(res?.slots) ? res.slots : [];
        setSlots(nextSlots);
        const firstOpen = nextSlots.find((s) => s.available);
        if (firstOpen && !nextSlots.find((s) => s.time === time && s.available)) {
          setTime(firstOpen.time);
        }
      })
      .catch(() => setSlots([]));
  }, [date, loadingStore, supabaseConfigured, schemaReady]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const created = await apiFetch<Reservation>('/api/reservations', {
        method: 'POST',
        body: JSON.stringify({
          customer_name: customerName,
          phone,
          email,
          reservation_date: date,
          reservation_time: time,
          guests,
          special_request: specialRequests,
        }),
      });
      setConfirmed(created);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete reservation.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF7F2] dark:bg-[#0B0B0B] py-12 transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-10">
        <div className="border-b border-[#E5DEC9] dark:border-white/10 pb-8 space-y-3">
          <p className="text-xs font-medium tracking-widest text-[#9A6B16] dark:text-[#D4A64A] uppercase">
            Family & Group Dining
          </p>
          <h1 className="font-display text-3xl sm:text-5xl font-bold text-[#181411] dark:text-white">
            Reserve Your Table
          </h1>
          <p className="text-sm sm:text-base text-[#5C5147] dark:text-[#E7DCCB]/80 max-w-2xl">
            Book your preferred date and dining slot. Live availability prevents double bookings and blocked private-event slots.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-5 gap-10 items-start">
          <div className="lg:col-span-3">
            {confirmed ? (
              <div className="p-8 rounded-2xl bg-white dark:bg-[#171717] border border-[#9A6B16]/40 dark:border-[#D4A64A]/40 space-y-6">
                <div className="flex items-center gap-3 text-[#9A6B16] dark:text-[#D4A64A]">
                  <CheckCircle2 className="w-8 h-8" />
                  <div>
                    <p className="text-xs uppercase tracking-wider">Reservation Request Received</p>
                    <h2 className="font-display text-2xl font-bold text-[#181411] dark:text-white">
                      Reference: <span className="font-mono">{confirmed.reference_code}</span>
                    </h2>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-xl bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/10 text-sm">
                  <div>
                    <span className="text-xs text-[#73675B] dark:text-[#E7DCCB]/60 block">Guest Name</span>
                    <span className="font-medium text-[#181411] dark:text-white">
                      {confirmed.customer_name}
                    </span>
                  </div>
                  <div>
                    <span className="text-xs text-[#73675B] dark:text-[#E7DCCB]/60 block">Status</span>
                    <span className="font-semibold text-[#9A6B16] dark:text-[#D4A64A]">
                      {confirmed.reservation_status}
                    </span>
                  </div>
                  <div>
                    <span className="text-xs text-[#73675B] dark:text-[#E7DCCB]/60 block">Date & Time</span>
                    <span className="font-mono text-[#181411] dark:text-white">
                      {confirmed.reservation_date} · {confirmed.reservation_time}
                    </span>
                  </div>
                  <div>
                    <span className="text-xs text-[#73675B] dark:text-[#E7DCCB]/60 block">Party Size</span>
                    <span className="font-mono text-[#181411] dark:text-white">
                      {confirmed.guests} Guests
                    </span>
                  </div>
                </div>
                <p className="text-xs text-[#5C5147] dark:text-[#E7DCCB]/75">
                  Our host desk will confirm your table shortly. You can also view reservation updates anytime inside your Customer Account.
                </p>
                <button
                  type="button"
                  onClick={() => setConfirmed(null)}
                  className="px-5 py-2.5 rounded-lg bg-[#B5121B] hover:bg-[#710D16] text-white text-xs font-semibold"
                >
                  Make Another Reservation
                </button>
              </div>
            ) : (
              <form
                onSubmit={handleSubmit}
                className="p-6 sm:p-8 rounded-2xl bg-white dark:bg-[#171717] border border-[#E5DEC9] dark:border-white/10 space-y-5"
              >
                {error && (
                  <div className="p-3.5 rounded-lg bg-[#B5121B]/10 dark:bg-[#710D16]/40 border border-[#B5121B] text-xs text-[#B5121B] dark:text-white">
                    {error}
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
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="e.g. Tariq Mahmood"
                      className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/10 text-sm text-[#181411] dark:text-white focus:outline-none focus:border-[#9A6B16] dark:focus:border-[#D4A64A]"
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
                      className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/10 text-sm text-[#181411] dark:text-white focus:outline-none focus:border-[#9A6B16] dark:focus:border-[#D4A64A]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#5C5147] dark:text-[#E7DCCB] mb-1.5">
                      Email Address *
                    </label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/10 text-sm text-[#181411] dark:text-white focus:outline-none focus:border-[#9A6B16] dark:focus:border-[#D4A64A]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#5C5147] dark:text-[#E7DCCB] mb-1.5">
                      Number of Guests *
                    </label>
                    <div className="relative">
                      <Users className="w-4 h-4 text-[#9A6B16] dark:text-[#D4A64A] absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="number"
                        min={1}
                        max={40}
                        required
                        value={guests}
                        onChange={(e) => setGuests(Number(e.target.value))}
                        className="w-full pl-10 pr-4 py-2.5 rounded-lg bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/10 text-sm text-[#181411] dark:text-white font-mono tabular-nums focus:outline-none focus:border-[#9A6B16] dark:focus:border-[#D4A64A]"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#5C5147] dark:text-[#E7DCCB] mb-1.5">
                    Select Date *
                  </label>
                  <div className="relative">
                    <Calendar className="w-4 h-4 text-[#9A6B16] dark:text-[#D4A64A] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="date"
                      required
                      min={today}
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      className="w-full pl-10 pr-4 py-2.5 rounded-lg bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/10 text-sm text-[#181411] dark:text-white focus:outline-none focus:border-[#9A6B16] dark:focus:border-[#D4A64A]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#5C5147] dark:text-[#E7DCCB] mb-2">
                    Available Dining Time Slots *
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {slots.map((slot) => (
                      <button
                        key={slot.time}
                        type="button"
                        disabled={!slot.available}
                        onClick={() => setTime(slot.time)}
                        title={slot.reason || 'Available'}
                        className={`px-3 py-2.5 rounded-lg border text-xs font-mono transition-colors ${
                          !slot.available
                            ? 'bg-black/5 dark:bg-white/5 border-black/5 dark:border-white/5 text-black/30 dark:text-white/30 line-through cursor-not-allowed'
                            : time === slot.time
                            ? 'bg-[#B5121B] border-[#B5121B] text-white font-semibold'
                            : 'bg-[#FAF7F2] dark:bg-[#0B0B0B] border-[#E5DEC9] dark:border-white/10 text-[#181411] dark:text-[#E7DCCB] hover:border-[#9A6B16] dark:hover:border-[#D4A64A]/60'
                        }`}
                      >
                        {slot.time}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#5C5147] dark:text-[#E7DCCB] mb-1.5">
                    Special Requests (Optional)
                  </label>
                  <textarea
                    rows={3}
                    value={specialRequests}
                    onChange={(e) => setSpecialRequests(e.target.value)}
                    placeholder="Family booth seating, birthday arrangement, baby chair..."
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/10 text-sm text-[#181411] dark:text-white placeholder:text-[#73675B]/70 dark:placeholder:text-[#E7DCCB]/40 focus:outline-none focus:border-[#9A6B16] dark:focus:border-[#D4A64A]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3.5 rounded-lg bg-[#B5121B] hover:bg-[#710D16] disabled:opacity-60 text-white text-sm font-semibold transition-colors"
                >
                  {submitting ? 'Confirming Availability...' : 'Submit Table Reservation'}
                </button>
              </form>
            )}
          </div>

          <div className="lg:col-span-2 space-y-6">
            <div className="rounded-2xl overflow-hidden border border-[#E5DEC9] dark:border-white/10 aspect-[16/10]">
              <DishImage
                src="/src/assets/images/restaurant_interior_dining_1795440669516.jpg"
                alt="Lazat family dining room"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-6 rounded-2xl bg-white dark:bg-[#171717] border border-[#E5DEC9] dark:border-white/10 space-y-4">
              <h3 className="font-display text-xl font-semibold text-[#181411] dark:text-white">
                Dining Notes
              </h3>
              <ul className="space-y-3 text-xs sm:text-sm text-[#5C5147] dark:text-[#E7DCCB]/80">
                <li className="flex items-start gap-2.5">
                  <Clock className="w-4 h-4 text-[#9A6B16] dark:text-[#D4A64A] shrink-0 mt-0.5" />
                  <span>Tables are held for 20 minutes past your selected time.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Users className="w-4 h-4 text-[#9A6B16] dark:text-[#D4A64A] shrink-0 mt-0.5" />
                  <span>For private family gatherings of 15+ guests, please mention seating preference in special requests.</span>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
