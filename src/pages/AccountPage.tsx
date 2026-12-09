import {
  Award,
  BellOff,
  Calendar,
  Camera,
  Heart,
  LogOut,
  MapPin,
  MessageSquareWarning,
  Package,
  Settings,
  ShoppingCart,
  Star,
  Tag,
  Trash2,
  User,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { DishImage } from '../components/DishImage';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import { apiFetch, formatPKR } from '../lib/api';
import { getSupabaseClient, onSupabaseClientReady } from '../lib/supabase';
import type { Address, CustomerCrmSummary, Order, Reservation } from '../types';

type Tab =
  | 'loyalty'
  | 'favorites'
  | 'orders'
  | 'reservations'
  | 'addresses'
  | 'profile'
  | 'review'
  | 'settings';

export function AccountPage() {
  const { user, loading, logout, refreshUser } = useAuth();
  const { products, favoriteIds, toggleFavorite, addToCart, showToast } = useStore();
  const navigate = useNavigate();

  const [tab, setTab] = useState<Tab>('loyalty');
  const [orders, setOrders] = useState<Order[]>([]);
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [crm, setCrm] = useState<CustomerCrmSummary | null>(null);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [newStreet, setNewStreet] = useState('');
  const [newCity, setNewCity] = useState('Lahore');
  const [newLabel, setNewLabel] = useState('Home');

  // Verified Feedback & Complaints state
  const [feedbackMode, setFeedbackMode] = useState<'review' | 'complaint' | 'suggestion'>('review');
  const [selectedOrderId, setSelectedOrderId] = useState<string>('');
  const [foodRating, setFoodRating] = useState(5);
  const [deliveryRating, setDeliveryRating] = useState(5);
  const [experienceRating, setExperienceRating] = useState(5);
  const [complaintCategory, setComplaintCategory] = useState('Food Quality');
  const [complaintSubject, setComplaintSubject] = useState('');
  const [complaintSeverity, setComplaintSeverity] = useState<'low' | 'medium' | 'high'>('medium');
  const [comment, setComment] = useState('');

  // Communication Preferences & Password
  const [marketingConsent, setMarketingConsent] = useState(false);
  const [emailNotifications, setEmailNotifications] = useState(true);
  const [whatsappNotifications, setWhatsappNotifications] = useState(true);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const loadAccountData = useCallback(async () => {
    if (!user) return;
    try {
      const [ords, resv, addrs, summary] = await Promise.all([
        apiFetch<Order[]>('/api/auth/orders'),
        apiFetch<Reservation[]>('/api/auth/reservations'),
        apiFetch<Address[]>('/api/auth/addresses'),
        apiFetch<CustomerCrmSummary>('/api/auth/crm-summary'),
      ]);
      setOrders(Array.isArray(ords) ? ords : []);
      setReservations(Array.isArray(resv) ? resv : []);
      setAddresses(Array.isArray(addrs) ? addrs : []);
      setCrm(summary ?? null);
      setDateOfBirth(summary?.profile?.date_of_birth || '');
      if (Array.isArray(summary?.deliveredOrders) && summary.deliveredOrders.length > 0) {
        setSelectedOrderId(String(summary.deliveredOrders[0].id));
      }
      if (summary?.communicationPreferences) {
        setMarketingConsent(summary.communicationPreferences.marketing_consent);
        setEmailNotifications(summary.communicationPreferences.email_notifications);
        setWhatsappNotifications(summary.communicationPreferences.whatsapp_notifications);
      }
    } catch {
      // handled gracefully
    }
  }, [user]);

  useEffect(() => {
    if (!user) return;
    setName(user.name);
    setPhone(user.phone);
    loadAccountData();
  }, [user, loadAccountData]);

  useEffect(() => {
    if (!user?.id) return;
    let activeChannel: ReturnType<NonNullable<ReturnType<typeof getSupabaseClient>>['channel']> | null = null;
    let activeClient = getSupabaseClient();

    const attach = (client: ReturnType<typeof getSupabaseClient>) => {
      if (!client) return;
      if (activeChannel && activeClient) {
        activeClient.removeChannel(activeChannel);
      }
      activeClient = client;
      activeChannel = client
        .channel(`account-orders-${user.id}`)
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'orders', filter: `customer_id=eq.${user.id}` },
          () => {
            loadAccountData();
          }
        )
        .subscribe();
    };

    if (activeClient) attach(activeClient);
    const unsubReady = onSupabaseClientReady((client) => attach(client));

    return () => {
      unsubReady();
      if (activeChannel && activeClient) {
        activeClient.removeChannel(activeChannel);
      }
    };
  }, [user?.id, loadAccountData]);

  if (loading) return <div className="min-h-screen bg-[#FAF7F2] dark:bg-[#0B0B0B]" />;
  if (!user) return <Navigate to="/login" replace />;

  const favoriteDishes = products.filter((p) => favoriteIds.includes(p.id));

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({ name, phone, date_of_birth: dateOfBirth }),
      });
      await refreshUser();
      await loadAccountData();
      showToast('Profile updated');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Update failed');
    }
  };

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const updated = await apiFetch<Address[]>('/api/auth/addresses', {
        method: 'POST',
        body: JSON.stringify({
          address_title: newLabel,
          complete_address: newStreet,
          city: newCity,
          is_default: true,
        }),
      });
      setAddresses(updated);
      setNewStreet('');
      showToast('Address saved');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save address');
    }
  };

  const handleDeleteAddress = async (id: number) => {
    try {
      await apiFetch(`/api/auth/addresses/${id}`, { method: 'DELETE' });
      setAddresses((prev) => prev.filter((a) => a.id !== id));
      showToast('Address removed');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to delete address');
    }
  };

  const handleFeedbackSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/auth/reviews', {
        method: 'POST',
        body: JSON.stringify({
          feedback_type: feedbackMode,
          order_id: selectedOrderId ? Number(selectedOrderId) : null,
          food_rating: foodRating,
          delivery_rating: deliveryRating,
          experience_rating: experienceRating,
          category: complaintCategory,
          subject: complaintSubject,
          severity: complaintSeverity,
          review_text: comment,
        }),
      });
      setComment('');
      setComplaintSubject('');
      await loadAccountData();
      showToast(
        feedbackMode === 'complaint'
          ? 'Your complaint has been logged for immediate management review.'
          : feedbackMode === 'suggestion'
          ? 'Thank you for sharing your suggestion.'
          : 'Thank you! Your verified review has been published.'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to submit feedback');
    }
  };

  const handleSavePreferences = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/auth/preferences', {
        method: 'PATCH',
        body: JSON.stringify({
          marketing_consent: marketingConsent,
          promotional_messages: marketingConsent,
          email_notifications: emailNotifications,
          whatsapp_notifications: whatsappNotifications,
        }),
      });
      await loadAccountData();
      showToast('Communication preferences updated');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update preferences');
    }
  };

  const handleUnsubscribeAll = async () => {
    try {
      await apiFetch('/api/auth/unsubscribe', { method: 'POST' });
      await loadAccountData();
      showToast('You have been unsubscribed from promotional messages.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to unsubscribe');
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      showToast('Password updated successfully');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update password');
    }
  };

  const pointValue = crm?.loyaltyConfig.point_redemption_value_pkr ?? 10;

  return (
    <div className="min-h-screen bg-[#FAF7F2] dark:bg-[#0B0B0B] py-12">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E5DEC9] dark:border-white/10 pb-6">
          <div>
            <p className="text-xs text-[#9A6B16] dark:text-[#D4A64A] uppercase tracking-widest font-semibold">
              Customer Account {crm ? `· ${crm.profile.customer_code} · ${crm.profile.membership_level} Member` : ''}
            </p>
            <h1 className="font-display text-3xl font-bold text-[#181411] dark:text-white">
              Welcome, {user.name}
            </h1>
          </div>
          <button
            type="button"
            onClick={async () => {
              await logout();
              navigate('/');
            }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white dark:bg-[#171717] border border-[#E5DEC9] dark:border-white/15 text-xs font-semibold text-[#5C5147] dark:text-[#E7DCCB] hover:border-[#9A6B16] dark:hover:text-white self-start shrink-0 whitespace-nowrap"
          >
            <LogOut className="w-4 h-4" /> Sign Out
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">
          <aside className="space-y-1.5">
            {[
              { id: 'loyalty', label: 'Loyalty & Rewards', icon: Award },
              {
                id: 'favorites',
                label: `Saved Dishes${favoriteDishes.length > 0 ? ` (${favoriteDishes.length})` : ''}`,
                icon: Heart,
              },
              { id: 'orders', label: 'Order History & Tracking', icon: Package },
              { id: 'reservations', label: 'Reservation History', icon: Calendar },
              { id: 'addresses', label: 'Saved Addresses', icon: MapPin },
              { id: 'profile', label: 'Personal Information', icon: User },
              { id: 'review', label: 'Reviews & Complaints', icon: Star },
              { id: 'settings', label: 'Privacy & Settings', icon: Settings },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id as Tab)}
                  className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-colors border ${
                    tab === item.id
                      ? 'bg-[#B5121B] border-[#B5121B] text-white'
                      : 'bg-white dark:bg-[#171717] border-[#E5DEC9] dark:border-white/10 text-[#5C5147] dark:text-[#E7DCCB]/80 hover:text-[#181411] dark:hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </aside>

          <div className="lg:col-span-3 p-6 sm:p-8 rounded-2xl bg-white dark:bg-[#171717] border border-[#E5DEC9] dark:border-white/10 shadow-sm">
            {tab === 'loyalty' && !crm && (
              <div className="py-10 text-center space-y-2">
                <p className="text-sm text-[#5C5147] dark:text-[#E7DCCB]/80">
                  Unable to load loyalty & rewards summary right now.
                </p>
                <p className="text-xs text-[#73675B] dark:text-[#E7DCCB]/55">
                  Ensure Supabase database migrations 001–006 have been executed, then refresh.
                </p>
              </div>
            )}

            {tab === 'loyalty' && crm && (
              <div className="space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E5DEC9] dark:border-white/10 pb-5">
                  <div>
                    <h2 className="font-display text-2xl font-bold text-[#181411] dark:text-white">
                      Lazat Rewards & Tier
                    </h2>
                    <p className="text-xs text-[#5C5147] dark:text-[#E7DCCB]/75 mt-1">
                      Earn {crm.loyaltyConfig.points_per_100_pkr} point per Rs. 100 spent on delivered orders. Each point saves Rs. {pointValue} at checkout.
                    </p>
                  </div>
                  <div className="text-left sm:text-right">
                    <span className="text-xs text-[#73675B] dark:text-[#E7DCCB]/60 block">
                      Current Tier
                    </span>
                    <span className="font-display text-2xl font-bold text-[#9A6B16] dark:text-[#D4A64A]">
                      {crm.profile.membership_level}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="p-4 rounded-xl bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/10">
                    <span className="text-xs text-[#73675B] dark:text-[#E7DCCB]/60">
                      Available Points
                    </span>
                    <div className="font-mono text-2xl font-bold text-[#9A6B16] dark:text-[#D4A64A] tabular-nums mt-1">
                      {crm.profile.loyalty_points} pts
                    </div>
                    <span className="text-[11px] text-[#5C5147] dark:text-[#E7DCCB]/70 font-mono">
                      Worth {formatPKR(crm.profile.loyalty_points * pointValue)}
                    </span>
                  </div>
                  <div className="p-4 rounded-xl bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/10">
                    <span className="text-xs text-[#73675B] dark:text-[#E7DCCB]/60">
                      Completed Orders
                    </span>
                    <div className="font-mono text-2xl font-bold text-[#181411] dark:text-white tabular-nums mt-1">
                      {crm.profile.total_orders}
                    </div>
                    <span className="text-[11px] text-[#5C5147] dark:text-[#E7DCCB]/70 font-mono">
                      {formatPKR(crm.profile.total_spending)} total spend
                    </span>
                  </div>
                  <div className="p-4 rounded-xl bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/10">
                    <span className="text-xs text-[#73675B] dark:text-[#E7DCCB]/60">
                      Lifetime Points
                    </span>
                    <div className="font-mono text-2xl font-bold text-[#181411] dark:text-white tabular-nums mt-1">
                      {crm.profile.lifetime_points} pts
                    </div>
                    <span className="text-[11px] text-[#5C5147] dark:text-[#E7DCCB]/70">
                      VIP at {formatPKR(crm.loyaltyConfig.vip_min_spending)} or {crm.loyaltyConfig.vip_min_orders} orders
                    </span>
                  </div>
                </div>

                {/* Eligible Offers */}
                <div className="space-y-3">
                  <h3 className="text-sm font-semibold text-[#181411] dark:text-white flex items-center gap-2">
                    <Tag className="w-4 h-4 text-[#9A6B16] dark:text-[#D4A64A]" /> Your Eligible Offers & Vouchers
                  </h3>
                  {crm.eligibleCoupons.length === 0 ? (
                    <p className="text-xs text-[#73675B] dark:text-[#E7DCCB]/60">
                      No active personalized coupons right now. Check back soon or reach higher tiers!
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {crm.eligibleCoupons.map((c) => (
                        <div
                          key={c.id}
                          className="p-4 rounded-xl bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#D4A64A]/40 dark:border-[#D4A64A]/30 flex items-center justify-between gap-3"
                        >
                          <div>
                            <div className="font-mono text-sm font-bold text-[#9A6B16] dark:text-[#D4A64A]">
                              {c.code}
                            </div>
                            <div className="text-xs text-[#181411] dark:text-white mt-0.5">
                              {c.title || c.code} ·{' '}
                              {c.discount_type === 'percentage'
                                ? `${c.discount_value}% OFF`
                                : `${formatPKR(c.discount_value)} OFF`}
                            </div>
                            <div className="text-[11px] text-[#73675B] dark:text-[#E7DCCB]/60 mt-0.5">
                              Min order {formatPKR(c.minimum_order_amount)} · {c.eligibility_type?.replace('_', ' ')}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard?.writeText(c.code);
                              showToast(`Copied ${c.code}`);
                            }}
                            className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#171717] border border-[#E5DEC9] dark:border-white/15 text-xs text-[#181411] dark:text-white hover:border-[#D4A64A] shrink-0"
                          >
                            Copy
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Points Ledger */}
                <div className="space-y-3">
                  <h3 className="text-sm font-semibold text-[#181411] dark:text-white">
                    Loyalty Points Activity
                  </h3>
                  {crm.loyaltyTransactions.length === 0 ? (
                    <p className="text-xs text-[#73675B] dark:text-[#E7DCCB]/60">
                      Points appear here automatically once your orders are delivered.
                    </p>
                  ) : (
                    <div className="divide-y divide-[#E5DEC9] dark:divide-white/10 rounded-xl bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/10">
                      {crm.loyaltyTransactions.map((tx) => (
                        <div key={tx.id} className="p-3.5 flex items-center justify-between gap-4 text-xs">
                          <div>
                            <div className="text-[#181411] dark:text-white font-medium">
                              {tx.description}
                            </div>
                            <div className="text-[#73675B] dark:text-[#E7DCCB]/55 font-mono mt-0.5">
                              {tx.created_at.slice(0, 16)} · {tx.transaction_type.replace('_', ' ')}
                            </div>
                          </div>
                          <span
                            className={`font-mono font-bold tabular-nums shrink-0 ${
                              tx.points >= 0 ? 'text-[#9A6B16] dark:text-[#D4A64A]' : 'text-[#B5121B]'
                            }`}
                          >
                            {tx.points >= 0 ? `+${tx.points}` : tx.points} pts
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {tab === 'favorites' && (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5DEC9] dark:border-white/10 pb-4">
                  <div>
                    <h2 className="font-display text-2xl font-bold text-[#181411] dark:text-white">
                      My Saved Dishes
                    </h2>
                    <p className="text-xs text-[#5C5147] dark:text-[#E7DCCB]/70 mt-1">
                      Reorder your favorite Pakistani specialties and traditional grills with one tap.
                    </p>
                  </div>
                  <Link
                    to="/menu"
                    className="px-4 py-2 rounded-lg bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/15 hover:border-[#D4A64A] text-xs font-semibold text-[#181411] dark:text-[#E7DCCB]"
                  >
                    Browse Full Menu
                  </Link>
                </div>

                {favoriteDishes.length === 0 ? (
                  <div className="py-12 text-center space-y-3 rounded-xl bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/10 px-4">
                    <Heart className="w-8 h-8 text-[#9A6B16] dark:text-[#D4A64A] mx-auto opacity-80" />
                    <p className="text-sm font-medium text-[#181411] dark:text-white">
                      No saved dishes yet
                    </p>
                    <p className="text-xs text-[#5C5147] dark:text-[#E7DCCB]/65 max-w-md mx-auto">
                      Tap the heart icon on any karahi, tikka, kebab, or traditional dessert across our menu to save it here.
                    </p>
                    <Link
                      to="/menu"
                      className="inline-block mt-1 px-5 py-2.5 rounded-lg bg-[#B5121B] hover:bg-[#710D16] text-white text-xs font-semibold"
                    >
                      Explore Menu
                    </Link>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {favoriteDishes.map((dish) => {
                      const basePrice =
                        dish.discount_price !== null && dish.discount_price < dish.price
                          ? dish.discount_price
                          : dish.variants[0]?.price ?? dish.price;
                      return (
                        <div
                          key={dish.id}
                          className="rounded-xl bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/10 overflow-hidden flex flex-col"
                        >
                          <div className="relative h-44">
                            <DishImage
                              src={dish.image_url}
                              alt={dish.name}
                              className="w-full h-full object-cover"
                            />
                            <button
                              type="button"
                              onClick={() => toggleFavorite(dish.id)}
                              aria-label={`Remove ${dish.name} from favorites`}
                              className="absolute top-3 right-3 w-8 h-8 rounded-full bg-white/90 dark:bg-black/75 text-[#B5121B] flex items-center justify-center shadow hover:scale-105 transition-transform"
                            >
                              <Heart className="w-4 h-4 fill-current" />
                            </button>
                          </div>
                          <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                            <div>
                              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#9A6B16] dark:text-[#D4A64A]">
                                {dish.category_name || 'Lazat Specialty'}
                              </div>
                              <h3 className="font-display text-lg font-bold text-[#181411] dark:text-white mt-0.5">
                                {dish.name}
                              </h3>
                              <p className="text-xs text-[#5C5147] dark:text-[#E7DCCB]/70 line-clamp-2 mt-1">
                                {dish.description}
                              </p>
                            </div>
                            <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E5DEC9] dark:border-white/10">
                              <span className="font-mono text-sm font-bold text-[#9A6B16] dark:text-[#D4A64A] tabular-nums">
                                {formatPKR(basePrice)}
                              </span>
                              <button
                                type="button"
                                disabled={!dish.is_available}
                                onClick={() => addToCart(dish, dish.variants[0] || null, 1)}
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#B5121B] hover:bg-[#710D16] disabled:opacity-45 text-white text-xs font-semibold"
                              >
                                <ShoppingCart className="w-3.5 h-3.5" />
                                {dish.is_available ? 'Add to Order' : 'Unavailable'}
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {tab === 'orders' && (
              <div className="space-y-4">
                <h2 className="font-display text-2xl font-bold text-[#181411] dark:text-white">
                  Order History
                </h2>
                {orders.length === 0 ? (
                  <p className="text-sm text-[#5C5147] dark:text-[#E7DCCB]/70">
                    You have not placed any orders yet.
                  </p>
                ) : (
                  <div className="space-y-4">
                    {orders.map((o) => (
                      <div
                        key={o.id}
                        className="p-4 rounded-xl bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/10 space-y-3"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                          <div>
                            <div className="font-mono text-sm font-semibold text-[#9A6B16] dark:text-[#D4A64A]">
                              {o.order_number}
                            </div>
                            <div className="text-xs text-[#5C5147] dark:text-[#E7DCCB]/75 mt-1">
                              {o.order_status} · Payment: {o.payment_status.replace('_', ' ')}
                              {(o.loyalty_points_earned ?? 0) > 0 && ` · +${o.loyalty_points_earned} pts earned`}
                            </div>
                          </div>
                          <div className="flex items-center gap-4">
                            <span className="font-mono text-sm font-semibold text-[#181411] dark:text-white tabular-nums">
                              {formatPKR(o.total_amount)}
                            </span>
                            <Link
                              to={`/track?order=${encodeURIComponent(o.order_number)}&phone=${encodeURIComponent(
                                o.customer_phone
                              )}`}
                              className="px-3.5 py-2 rounded-lg bg-[#B5121B] hover:bg-[#710D16] text-white text-xs font-semibold shrink-0 whitespace-nowrap"
                            >
                              Track Order
                            </Link>
                          </div>
                        </div>
                        {o.items && o.items.length > 0 && (
                          <div className="flex flex-wrap gap-2 pt-2 border-t border-[#E5DEC9] dark:border-white/10">
                            {o.items.map((it) => (
                              <div
                                key={it.id}
                                className="flex items-center gap-2 pr-2.5 rounded-lg bg-white dark:bg-[#171717] border border-[#E5DEC9] dark:border-white/10 overflow-hidden"
                              >
                                <DishImage
                                  src={it.image_url}
                                  alt={it.product_name}
                                  className="w-9 h-9 object-cover shrink-0"
                                />
                                <span className="text-[11px] text-[#5C5147] dark:text-[#E7DCCB] py-1">
                                  {it.quantity}× {it.product_name}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {tab === 'reservations' && (
              <div className="space-y-4">
                <h2 className="font-display text-2xl font-bold text-[#181411] dark:text-white">
                  Reservation History
                </h2>
                {reservations.length === 0 ? (
                  <p className="text-sm text-[#5C5147] dark:text-[#E7DCCB]/70">
                    No table reservations found.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {reservations.map((r) => (
                      <div
                        key={r.id}
                        className="p-4 rounded-xl bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/10 flex items-center justify-between"
                      >
                        <div>
                          <div className="font-mono text-sm font-semibold text-[#9A6B16] dark:text-[#D4A64A]">
                            {r.reference_code}
                          </div>
                          <div className="text-xs text-[#5C5147] dark:text-[#E7DCCB]/80 mt-1">
                            {r.reservation_date} at {r.reservation_time} · {r.guests} Guests
                          </div>
                        </div>
                        <span className="text-xs font-semibold text-[#181411] dark:text-white">
                          {r.reservation_status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {tab === 'addresses' && (
              <div className="space-y-6">
                <h2 className="font-display text-2xl font-bold text-[#181411] dark:text-white">
                  Saved Addresses
                </h2>
                <form onSubmit={handleAddAddress} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    required
                    value={newLabel}
                    onChange={(e) => setNewLabel(e.target.value)}
                    placeholder="Label (Home/Office)"
                    className="px-3.5 py-2.5 rounded-lg bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/10 text-sm text-[#181411] dark:text-white"
                  />
                  <input
                    type="text"
                    required
                    value={newStreet}
                    onChange={(e) => setNewStreet(e.target.value)}
                    placeholder="Street & Block"
                    className="px-3.5 py-2.5 rounded-lg bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/10 text-sm text-[#181411] dark:text-white"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2.5 rounded-lg bg-[#B5121B] hover:bg-[#710D16] text-white text-xs font-semibold"
                  >
                    Save Address
                  </button>
                </form>

                <div className="space-y-3">
                  {addresses.map((a) => (
                    <div
                      key={a.id}
                      className="p-4 rounded-xl bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/10 flex items-center justify-between"
                    >
                      <div>
                        <div className="text-sm font-semibold text-[#181411] dark:text-white">
                          {a.address_title}
                        </div>
                        <div className="text-xs text-[#5C5147] dark:text-[#E7DCCB]/75">
                          {a.complete_address}, {a.city}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteAddress(a.id)}
                        className="text-[#73675B] dark:text-[#E7DCCB]/50 hover:text-[#B5121B]"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {tab === 'profile' && (
              <form onSubmit={handleSaveProfile} className="space-y-4 max-w-md">
                <h2 className="font-display text-2xl font-bold text-[#181411] dark:text-white">
                  Personal Information
                </h2>
                <div className="flex items-center gap-4 pb-2">
                  <div className="w-16 h-16 rounded-full bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/15 overflow-hidden flex items-center justify-center shrink-0">
                    {user.avatar_url ? (
                      <img src={user.avatar_url} alt={user.name} className="w-full h-full object-cover" />
                    ) : (
                      <User className="w-7 h-7 text-[#9A6B16] dark:text-[#D4A64A]" />
                    )}
                  </div>
                  <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/15 hover:border-[#D4A64A] text-xs font-semibold text-[#9A6B16] dark:text-[#D4A64A] cursor-pointer">
                    <Camera className="w-3.5 h-3.5" />
                    {uploadingAvatar ? 'Uploading...' : 'Upload Profile Photo'}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        setUploadingAvatar(true);
                        try {
                          const fd = new FormData();
                          fd.append('image', f);
                          await apiFetch<{ avatar_url: string }>('/api/auth/avatar', {
                            method: 'POST',
                            body: fd,
                          });
                          await refreshUser();
                          await loadAccountData();
                          showToast('Profile photo updated');
                        } catch (err) {
                          showToast(err instanceof Error ? err.message : 'Upload failed');
                        } finally {
                          setUploadingAvatar(false);
                        }
                      }}
                    />
                  </label>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#5C5147] dark:text-[#E7DCCB] mb-1">Full Name</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/10 text-sm text-[#181411] dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#5C5147] dark:text-[#E7DCCB] mb-1">Email</label>
                  <input
                    type="email"
                    disabled
                    value={user.email}
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#F2ECE1] dark:bg-[#0B0B0B]/50 border border-[#E5DEC9] dark:border-white/10 text-sm text-[#73675B] dark:text-[#E7DCCB]/50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#5C5147] dark:text-[#E7DCCB] mb-1">
                    Phone Number
                  </label>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/10 text-sm text-[#181411] dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#5C5147] dark:text-[#E7DCCB] mb-1">
                    Date of Birth{' '}
                    <span className="text-[#9A6B16] dark:text-[#D4A64A]">(For birthday loyalty bonus)</span>
                  </label>
                  <input
                    type="date"
                    value={dateOfBirth}
                    onChange={(e) => setDateOfBirth(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/10 text-sm text-[#181411] dark:text-white"
                  />
                </div>
                <button
                  type="submit"
                  className="px-6 py-2.5 rounded-lg bg-[#B5121B] hover:bg-[#710D16] text-white text-xs font-semibold"
                >
                  Save Profile
                </button>
              </form>
            )}

            {tab === 'review' && (
              <div className="space-y-8">
                <div>
                  <h2 className="font-display text-2xl font-bold text-[#181411] dark:text-white">
                    Verified Feedback & Support
                  </h2>
                  <p className="text-xs text-[#5C5147] dark:text-[#E7DCCB]/75 mt-1">
                    Verified order reviews publish directly to guests. Complaints go straight to Lazat management.
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  {[
                    { id: 'review', label: 'Verified Order Review' },
                    { id: 'complaint', label: 'Report a Complaint' },
                    { id: 'suggestion', label: 'Share Suggestion' },
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setFeedbackMode(m.id as typeof feedbackMode)}
                      className={`px-4 py-2 rounded-lg text-xs font-semibold border ${
                        feedbackMode === m.id
                          ? 'bg-[#B5121B] border-[#B5121B] text-white'
                          : 'bg-[#FAF7F2] dark:bg-[#0B0B0B] border-[#E5DEC9] dark:border-white/10 text-[#5C5147] dark:text-[#E7DCCB]'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                <form onSubmit={handleFeedbackSubmit} className="space-y-4 max-w-xl">
                  {feedbackMode === 'review' && (
                    <div>
                      <label className="block text-xs font-semibold text-[#5C5147] dark:text-[#E7DCCB] mb-1.5">
                        Select Completed (Delivered) Order *
                      </label>
                      {crm && crm.deliveredOrders.length > 0 ? (
                        <select
                          required
                          value={selectedOrderId}
                          onChange={(e) => setSelectedOrderId(e.target.value)}
                          className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/10 text-sm text-[#181411] dark:text-white"
                        >
                          {crm.deliveredOrders.map((o) => (
                            <option key={o.id} value={o.id}>
                              {o.order_number} · {formatPKR(o.total_amount)} ({o.created_at.slice(0, 10)})
                            </option>
                          ))}
                        </select>
                      ) : (
                        <p className="text-xs text-[#9A6B16] dark:text-[#D4A64A] bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#D4A64A]/40 p-3 rounded-lg">
                          You can submit a verified review as soon as one of your orders is marked Delivered. You can still submit a Suggestion or Complaint anytime.
                        </p>
                      )}
                    </div>
                  )}

                  {feedbackMode === 'review' && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs text-[#5C5147] dark:text-[#E7DCCB] mb-1">
                          Food Quality
                        </label>
                        <select
                          value={foodRating}
                          onChange={(e) => setFoodRating(Number(e.target.value))}
                          className="w-full px-3 py-2 rounded-lg bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/10 text-xs text-[#181411] dark:text-white"
                        >
                          {[5, 4, 3, 2, 1].map((n) => (
                            <option key={n} value={n}>
                              {n} ★
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs text-[#5C5147] dark:text-[#E7DCCB] mb-1">
                          Delivery / Timing
                        </label>
                        <select
                          value={deliveryRating}
                          onChange={(e) => setDeliveryRating(Number(e.target.value))}
                          className="w-full px-3 py-2 rounded-lg bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/10 text-xs text-[#181411] dark:text-white"
                        >
                          {[5, 4, 3, 2, 1].map((n) => (
                            <option key={n} value={n}>
                              {n} ★
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs text-[#5C5147] dark:text-[#E7DCCB] mb-1">
                          Hospitality
                        </label>
                        <select
                          value={experienceRating}
                          onChange={(e) => setExperienceRating(Number(e.target.value))}
                          className="w-full px-3 py-2 rounded-lg bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/10 text-xs text-[#181411] dark:text-white"
                        >
                          {[5, 4, 3, 2, 1].map((n) => (
                            <option key={n} value={n}>
                              {n} ★
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  )}

                  {feedbackMode === 'complaint' && (
                    <div className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs text-[#5C5147] dark:text-[#E7DCCB] mb-1">
                            Issue Category
                          </label>
                          <select
                            value={complaintCategory}
                            onChange={(e) => setComplaintCategory(e.target.value)}
                            className="w-full px-3 py-2 rounded-lg bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/10 text-xs text-[#181411] dark:text-white"
                          >
                            <option value="Food Quality">Food Quality</option>
                            <option value="Late Delivery">Late Delivery</option>
                            <option value="Missing Item">Missing Item</option>
                            <option value="Packaging">Packaging</option>
                            <option value="Service & Hospitality">Service & Hospitality</option>
                            <option value="Billing / Payment">Billing / Payment</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs text-[#5C5147] dark:text-[#E7DCCB] mb-1">
                            Severity
                          </label>
                          <select
                            value={complaintSeverity}
                            onChange={(e) => setComplaintSeverity(e.target.value as 'low' | 'medium' | 'high')}
                            className="w-full px-3 py-2 rounded-lg bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/10 text-xs text-[#181411] dark:text-white"
                          >
                            <option value="low">Low</option>
                            <option value="medium">Medium</option>
                            <option value="high">High</option>
                          </select>
                        </div>
                      </div>
                      {orders.length > 0 && (
                        <div>
                          <label className="block text-xs text-[#5C5147] dark:text-[#E7DCCB] mb-1">
                            Related Order (Optional)
                          </label>
                          <select
                            value={selectedOrderId}
                            onChange={(e) => setSelectedOrderId(e.target.value)}
                            className="w-full px-3 py-2 rounded-lg bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/10 text-xs text-[#181411] dark:text-white"
                          >
                            <option value="">Not linked to an order</option>
                            {orders.map((o) => (
                              <option key={o.id} value={o.id}>
                                {o.order_number} · {o.order_status}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                      <div>
                        <label className="block text-xs text-[#5C5147] dark:text-[#E7DCCB] mb-1">
                          Subject *
                        </label>
                        <input
                          type="text"
                          required
                          value={complaintSubject}
                          onChange={(e) => setComplaintSubject(e.target.value)}
                          placeholder="Brief summary of the issue"
                          className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/10 text-sm text-[#181411] dark:text-white"
                        />
                      </div>
                    </div>
                  )}

                  <textarea
                    rows={4}
                    required
                    minLength={8}
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder={
                      feedbackMode === 'complaint'
                        ? 'Describe what happened so our manager can resolve this...'
                        : 'Tell us about your karahi, BBQ, or dining hospitality...'
                    }
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/10 text-sm text-[#181411] dark:text-white"
                  />
                  <button
                    type="submit"
                    disabled={feedbackMode === 'review' && (!crm || crm.deliveredOrders.length === 0)}
                    className="px-6 py-2.5 rounded-lg bg-[#B5121B] hover:bg-[#710D16] disabled:opacity-50 text-white text-xs font-semibold"
                  >
                    {feedbackMode === 'complaint'
                      ? 'Submit Complaint'
                      : feedbackMode === 'suggestion'
                      ? 'Send Suggestion'
                      : 'Publish Verified Review'}
                  </button>
                </form>

                {/* Past Complaints & Responses */}
                {crm && crm.myComplaints.length > 0 && (
                  <div className="space-y-3 pt-4 border-t border-[#E5DEC9] dark:border-white/10">
                    <h3 className="text-sm font-semibold text-[#181411] dark:text-white flex items-center gap-2">
                      <MessageSquareWarning className="w-4 h-4 text-[#9A6B16] dark:text-[#D4A64A]" /> Your Complaints & Resolutions
                    </h3>
                    {crm.myComplaints.map((c) => (
                      <div
                        key={c.id}
                        className="p-4 rounded-xl bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/10 space-y-2"
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-[#181411] dark:text-white">
                            {c.subject}{' '}
                            <span className="text-[#73675B] dark:text-[#E7DCCB]/60">({c.category})</span>
                          </span>
                          <span className="font-mono text-[#9A6B16] dark:text-[#D4A64A] uppercase">
                            {c.complaint_status}
                          </span>
                        </div>
                        <p className="text-xs text-[#5C5147] dark:text-[#E7DCCB]/80">{c.description}</p>
                        {c.admin_response && (
                          <div className="p-2.5 rounded bg-white dark:bg-[#171717] border-l-2 border-[#D4A64A] text-xs text-[#181411] dark:text-white">
                            <span className="text-[#9A6B16] dark:text-[#D4A64A] font-semibold">
                              Lazat Response:{' '}
                            </span>
                            {c.admin_response}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {crm && crm.myFeedback.length > 0 && (
                  <div className="space-y-3 pt-4 border-t border-[#E5DEC9] dark:border-white/10">
                    <h3 className="text-sm font-semibold text-[#181411] dark:text-white">
                      Your Reviews & Suggestions
                    </h3>
                    {crm.myFeedback.map((f) => (
                      <div
                        key={f.id}
                        className="p-4 rounded-xl bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/10 space-y-1.5 text-xs"
                      >
                        <div className="flex justify-between text-[#9A6B16] dark:text-[#D4A64A] font-mono">
                          <span>
                            {f.feedback_type?.toUpperCase()} {f.order_number ? `· ${f.order_number}` : ''}
                          </span>
                          <span>{f.rating} ★</span>
                        </div>
                        <p className="text-[#5C5147] dark:text-[#E7DCCB]">{f.review_text}</p>
                        {f.admin_response && (
                          <div className="text-[#181411] dark:text-white pt-1">
                            <span className="text-[#9A6B16] dark:text-[#D4A64A]">Reply:</span>{' '}
                            {f.admin_response}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {tab === 'settings' && (
              <div className="space-y-8 max-w-xl">
                <form onSubmit={handleSavePreferences} className="space-y-4">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <h2 className="font-display text-2xl font-bold text-[#181411] dark:text-white">
                        Communication & Marketing Consent
                      </h2>
                      <p className="text-xs text-[#5C5147] dark:text-[#E7DCCB]/75 mt-1">
                        Control how Lazat Restaurant reaches out with special offers or notifications.
                      </p>
                    </div>
                  </div>

                  <div className="space-y-2.5 p-4 rounded-xl bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/10 text-xs text-[#5C5147] dark:text-[#E7DCCB]">
                    <label className="flex items-center justify-between cursor-pointer">
                      <span className="font-semibold text-[#181411] dark:text-white">
                        Marketing Promotions Opt-In
                      </span>
                      <input
                        type="checkbox"
                        checked={marketingConsent}
                        onChange={(e) => setMarketingConsent(e.target.checked)}
                        className="accent-[#D4A64A]"
                      />
                    </label>
                    <label className="flex items-center justify-between cursor-pointer">
                      <span>Email Notifications & Special Offers</span>
                      <input
                        type="checkbox"
                        checked={emailNotifications}
                        onChange={(e) => setEmailNotifications(e.target.checked)}
                        className="accent-[#D4A64A]"
                      />
                    </label>
                    <label className="flex items-center justify-between cursor-pointer">
                      <span>WhatsApp Updates & Promotions</span>
                      <input
                        type="checkbox"
                        checked={whatsappNotifications}
                        onChange={(e) => setWhatsappNotifications(e.target.checked)}
                        className="accent-[#D4A64A]"
                      />
                    </label>
                  </div>

                  <div className="flex flex-wrap gap-3">
                    <button
                      type="submit"
                      className="px-5 py-2.5 rounded-lg bg-[#B5121B] hover:bg-[#710D16] text-white text-xs font-semibold"
                    >
                      Save Preferences
                    </button>
                    <button
                      type="button"
                      onClick={handleUnsubscribeAll}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/15 text-xs text-[#5C5147] dark:text-[#E7DCCB] hover:border-[#B5121B]"
                    >
                      <BellOff className="w-3.5 h-3.5" /> Unsubscribe from All Promotions
                    </button>
                  </div>
                </form>

                <form onSubmit={handleChangePassword} className="space-y-4 pt-6 border-t border-[#E5DEC9] dark:border-white/10">
                  <h2 className="font-display text-2xl font-bold text-[#181411] dark:text-white">
                    Change Password
                  </h2>
                  <input
                    type="password"
                    required
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Current password"
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/10 text-sm text-[#181411] dark:text-white"
                  />
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="New password (min 8 chars)"
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/10 text-sm text-[#181411] dark:text-white"
                  />
                  <button
                    type="submit"
                    className="px-6 py-2.5 rounded-lg bg-[#B5121B] hover:bg-[#710D16] text-white text-xs font-semibold"
                  >
                    Update Password
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
