import {
  AlertTriangle,
  Award,
  Cake,
  CheckCircle2,
  Eye,
  Filter,
  History,
  Layers,
  Mail,
  MessageSquareWarning,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Tag,
  Trash2,
  TrendingUp,
  Users,
  X,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { DishImage } from "../DishImage";
import { apiFetch, formatPKR } from "../../lib/api";
import type {
  Category,
  ContactMessage,
  Coupon,
  LoyaltySettings,
  LoyaltyTransaction,
  MembershipLevel,
  Order,
  Product,
} from "../../types";

interface CrmDashboardData {
  totalRegisteredCustomers: number;
  activeCustomers: number;
  newCustomersThisMonth: number;
  returningCustomers: number;
  inactiveCustomers: number;
  totalCustomerSpending: number;
  totalCompletedOrActiveOrders: number;
  averageOrderValue: number;
  customerRetentionRate: number;
  mostLoyalCustomers: {
    id: string;
    full_name: string;
    email: string;
    phone: string;
    membership_level: MembershipLevel;
    loyalty_points: number;
    total_orders: number;
    total_spending: number;
    last_order_at: string | null;
  }[];
  mostPopularFoodItems: {
    name: string;
    total_qty: number;
    order_count: number;
    total_revenue: number;
  }[];
  unreadComplaintsCount: number;
  openComplaintsCount: number;
  todaysBirthdaysCount: number;
  inactiveThresholdDays: number;
  segmentCounts: { segment_key: string; count: number }[];
}

interface CrmCustomerListItem {
  id: string;
  customer_code: string;
  user_id: string | null;
  full_name: string;
  email: string;
  phone: string;
  date_of_birth: string;
  membership_level: MembershipLevel;
  loyalty_points: number;
  total_orders: number;
  total_spending: number;
  average_order_value: number;
  last_order_at: string | null;
  created_at: string;
  segments: string[];
  favourite_foods: string[];
  marketing_consent: boolean;
}

interface CrmCustomer360 {
  profile: CrmCustomerListItem & {
    lifetime_points: number;
    preferred_payment_method: string;
    crm_notes: string;
    email_notifications: boolean;
    whatsapp_notifications: boolean;
    promotional_messages: boolean;
    unsubscribed_at: string | null;
  };
  savedAddresses: {
    id: number;
    address_title: string;
    complete_address: string;
    city: string;
    delivery_instructions: string;
  }[];
  orderAddresses: { street: string; city: string }[];
  orders: Order[];
  favouriteItems: {
    name: string;
    image_url: string;
    total_qty: number;
    total_spent: number;
  }[];
  favouriteCategories: {
    category_name: string;
    total_qty: number;
    total_spent: number;
  }[];
  paymentPreferences: {
    payment_method: string;
    count: number;
    total_amount: number;
  }[];
  reservations: {
    id: number;
    reference_code: string;
    reservation_date: string;
    reservation_time: string;
    guests: number;
    reservation_status: string;
  }[];
  loyaltyTransactions: LoyaltyTransaction[];
  feedback: {
    id: number;
    feedback_type: string;
    rating: number;
    review_text: string;
    admin_response: string;
    created_at: string;
  }[];
  complaints: {
    id: number;
    category: string;
    subject: string;
    description: string;
    severity: string;
    complaint_status: string;
    admin_response: string;
    created_at: string;
  }[];
  communicationLogs: {
    id: number;
    channel: string;
    message_type: string;
    subject: string;
    status: string;
    created_at: string;
  }[];
}

interface SegmentationRules {
  new_customer_days: number;
  regular_min_orders: number;
  loyal_min_orders: number;
  high_spending_min_pkr: number;
  inactive_days: number;
}

const SEGMENT_LABELS: Record<string, string> = {
  new: "New Customers",
  regular: "Regular Customers",
  loyal: "Loyal Customers",
  vip: "VIP Customers",
  inactive: "Inactive Customers",
  high_spending: "High-Spending Customers",
};

// 1. CRM Dashboard Overview
export function CrmDashboardSection({
  onNavigateTab,
  onSelectCustomer,
}: {
  onNavigateTab: (tab: string) => void;
  onSelectCustomer: (customerId: string) => void;
}) {
  const [data, setData] = useState<CrmDashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<CrmDashboardData>("/api/admin/crm/dashboard");
      setData(res);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  if (loading && !data) {
    return (
      <div className="p-8 text-sm text-[#E7DCCB]/70">
        Loading live CRM telemetry...
      </div>
    );
  }
  if (!data) return null;

  const kpis = [
    {
      label: "Total Registered Customers",
      value: data.totalRegisteredCustomers.toLocaleString(),
    },
    { label: "Active Customers", value: data.activeCustomers.toLocaleString() },
    {
      label: "New Customers This Month",
      value: data.newCustomersThisMonth.toLocaleString(),
    },
    {
      label: "Returning Customers (2+)",
      value: data.returningCustomers.toLocaleString(),
    },
    {
      label: `Inactive (${data.inactiveThresholdDays}+ days)`,
      value: data.inactiveCustomers.toLocaleString(),
    },
    {
      label: "Total Customer Spending",
      value: formatPKR(data.totalCustomerSpending),
    },
    { label: "Average Order Value", value: formatPKR(data.averageOrderValue) },
    {
      label: "Customer Retention Rate",
      value: `${data.customerRetentionRate}%`,
    },
  ];

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-widest text-[#D4A64A]">
            Live Database CRM
          </p>
          <h2 className="font-display text-2xl font-bold text-white mt-0.5">
            Customer Relationship Overview
          </h2>
        </div>
        <button
          type="button"
          onClick={() => load()}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#171717] border border-white/15 hover:border-[#D4A64A] text-xs font-semibold text-[#E7DCCB] shrink-0 whitespace-nowrap"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Refresh Stats
        </button>
      </div>

      {(data.unreadComplaintsCount > 0 || data.todaysBirthdaysCount > 0) && (
        <div className="p-4 rounded-xl bg-[#710D16]/25 border border-[#D4A64A]/40 flex flex-wrap items-center justify-between gap-4 text-xs">
          <div className="flex flex-wrap items-center gap-5">
            {data.unreadComplaintsCount > 0 && (
              <button
                type="button"
                onClick={() => onNavigateTab("crm-feedback")}
                className="inline-flex items-center gap-2 text-white hover:text-[#D4A64A] font-semibold"
              >
                <AlertTriangle className="w-4 h-4 text-[#B5121B]" />
                {data.unreadComplaintsCount} unread complaint(s) awaiting
                attention
              </button>
            )}
            {data.todaysBirthdaysCount > 0 && (
              <button
                type="button"
                onClick={() => onNavigateTab("crm-automations")}
                className="inline-flex items-center gap-2 text-[#D4A64A] font-semibold hover:underline"
              >
                <Cake className="w-4 h-4" />
                {data.todaysBirthdaysCount} guest birthday(s) today
              </button>
            )}
          </div>
          <span className="text-[#E7DCCB]/70 font-mono">
            Open complaints: {data.openComplaintsCount}
          </span>
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map((k) => (
          <div
            key={k.label}
            className="p-5 rounded-xl bg-[#171717] border border-white/10"
          >
            <p className="text-xs text-[#E7DCCB]/70">{k.label}</p>
            <p className="font-mono text-2xl font-bold text-[#D4A64A] tabular-nums mt-1.5">
              {k.value}
            </p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="p-6 rounded-xl bg-[#171717] border border-white/10 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-lg font-semibold text-white">
              Most Loyal Customers
            </h3>
            <button
              type="button"
              onClick={() => onNavigateTab("crm-customers")}
              className="text-xs text-[#D4A64A] hover:underline"
            >
              View Directory
            </button>
          </div>
          {data.mostLoyalCustomers.length === 0 ? (
            <p className="text-xs text-[#E7DCCB]/60 py-6 text-center">
              No customer records yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-[#E7DCCB]/60 border-b border-white/10">
                    <th className="py-2">Guest</th>
                    <th className="py-2">Tier</th>
                    <th className="py-2 text-right">Orders</th>
                    <th className="py-2 text-right">Spend</th>
                  </tr>
                </thead>
                <tbody>
                  {data.mostLoyalCustomers.map((c) => (
                    <tr
                      key={c.id}
                      onClick={() => onSelectCustomer(c.id)}
                      className="border-b border-white/5 hover:bg-white/[0.03] cursor-pointer"
                    >
                      <td className="py-2.5">
                        <div className="text-white font-medium">
                          {c.full_name}
                        </div>
                        <div className="text-[11px] text-[#E7DCCB]/55">
                          {c.email || c.phone}
                        </div>
                      </td>
                      <td className="py-2.5 font-mono text-[#D4A64A]">
                        {c.membership_level}
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-[#E7DCCB]">
                        {c.total_orders}
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-white font-semibold">
                        {formatPKR(c.total_spending)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="p-6 rounded-xl bg-[#171717] border border-white/10 space-y-4">
          <h3 className="font-display text-lg font-semibold text-white">
            Most Popular Food Items
          </h3>
          {data.mostPopularFoodItems.length === 0 ? (
            <p className="text-xs text-[#E7DCCB]/60 py-6 text-center">
              No food orders recorded yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-[#E7DCCB]/60 border-b border-white/10">
                    <th className="py-2">Dish</th>
                    <th className="py-2 text-right">Qty</th>
                    <th className="py-2 text-right">Orders</th>
                    <th className="py-2 text-right">Revenue</th>
                  </tr>
                </thead>
                <tbody>
                  {data.mostPopularFoodItems.map((item) => (
                    <tr key={item.name} className="border-b border-white/5">
                      <td className="py-2.5 text-white font-medium">
                        {item.name}
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-[#E7DCCB]">
                        {item.total_qty}
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-[#E7DCCB]/70">
                        {item.order_count}
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-[#D4A64A]">
                        {formatPKR(item.total_revenue)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// 2, 3, 4. Customer Profiles Directory + Search & Filter + 360° Drawer
export function CrmCustomersSection({
  initialCustomerId,
  onClearInitial,
  showToast,
}: {
  initialCustomerId?: string | null;
  onClearInitial?: () => void;
  showToast: (msg: string) => void;
}) {
  const [customers, setCustomers] = useState<CrmCustomerListItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState("");
  const [segment, setSegment] = useState("all");
  const [membership, setMembership] = useState("all");
  const [minOrders, setMinOrders] = useState("");
  const [minSpending, setMinSpending] = useState("");
  const [lastOrderDays, setLastOrderDays] = useState("");
  const [favouriteFood, setFavouriteFood] = useState("");
  const [registeredFrom, setRegisteredFrom] = useState("");

  const [detail, setDetail] = useState<CrmCustomer360 | null>(null);
  const [inspectOrder, setInspectOrder] = useState<Order | null>(null);
  const [notesDraft, setNotesDraft] = useState("");
  const [dobDraft, setDobDraft] = useState("");
  const [pointsDelta, setPointsDelta] = useState(0);
  const [pointsReason, setPointsReason] = useState("");

  const fetchCustomers = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set("search", search.trim());
      if (segment !== "all") qs.set("segment", segment);
      if (membership !== "all") qs.set("membership", membership);
      if (minOrders) qs.set("minOrders", minOrders);
      if (minSpending) qs.set("minSpending", minSpending);
      if (lastOrderDays) qs.set("lastOrderDays", lastOrderDays);
      if (favouriteFood.trim()) qs.set("favouriteFood", favouriteFood.trim());
      if (registeredFrom) qs.set("registeredFrom", registeredFrom);

      const rows = await apiFetch<CrmCustomerListItem[]>(
        `/api/admin/crm/customers?${qs.toString()}`,
      );
      setCustomers(rows);
    } finally {
      setLoading(false);
    }
  }, [
    search,
    segment,
    membership,
    minOrders,
    minSpending,
    lastOrderDays,
    favouriteFood,
    registeredFrom,
  ]);

  useEffect(() => {
    fetchCustomers().catch(() => {});
  }, [fetchCustomers]);

  const openProfile = useCallback(
    async (id: string) => {
      try {
        const res = await apiFetch<CrmCustomer360>(
          `/api/admin/crm/customers/${id}`,
        );
        setDetail(res);
        setNotesDraft(res.profile.crm_notes || "");
        setDobDraft(res.profile.date_of_birth || "");
        setPointsDelta(0);
        setPointsReason("");
      } catch (err) {
        showToast(
          err instanceof Error
            ? err.message
            : "Unable to load customer profile.",
        );
      }
    },
    [showToast],
  );

  useEffect(() => {
    if (initialCustomerId) {
      openProfile(initialCustomerId);
      onClearInitial?.();
    }
  }, [initialCustomerId, openProfile, onClearInitial]);

  const handleUpdateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    try {
      await apiFetch(`/api/admin/crm/customers/${detail.profile.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          crm_notes: notesDraft,
          date_of_birth: dobDraft,
          point_adjustment: pointsDelta,
          adjustment_reason: pointsReason,
        }),
      });
      showToast("Customer CRM profile updated.");
      await openProfile(detail.profile.id);
      await fetchCustomers();
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : "Unable to update customer profile.",
      );
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-widest text-[#D4A64A]">
            Customer 360° Directory
          </p>
          <h2 className="font-display text-2xl font-bold text-white">
            Customer Profiles ({customers.length})
          </h2>
        </div>
        <button
          type="button"
          onClick={async () => {
            try {
              await apiFetch("/api/admin/crm/automations/sync", {
                method: "POST",
              });
              await fetchCustomers();
              showToast("CRM segments & profiles synchronized with orders.");
            } catch (err) {
              showToast(
                err instanceof Error
                  ? err.message
                  : "Unable to sync CRM profiles.",
              );
            }
          }}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#171717] border border-white/15 hover:border-[#D4A64A] text-xs font-semibold text-[#D4A64A] shrink-0 whitespace-nowrap"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Sync All Profiles
        </button>
      </div>

      {/* Filters */}
      <div className="p-4 rounded-xl bg-[#171717] border border-white/10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search name, email, phone, ID..."
          className="px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 text-white"
        />
        <select
          value={segment}
          onChange={(e) => setSegment(e.target.value)}
          className="px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 text-white"
        >
          <option value="all">All Segments</option>
          {Object.entries(SEGMENT_LABELS).map(([k, lbl]) => (
            <option key={k} value={k}>
              {lbl}
            </option>
          ))}
        </select>
        <select
          value={membership}
          onChange={(e) => setMembership(e.target.value)}
          className="px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 text-white"
        >
          <option value="all">All Membership Tiers</option>
          {["Bronze", "Silver", "Gold", "VIP"].map((lvl) => (
            <option key={lvl} value={lvl}>
              {lvl}
            </option>
          ))}
        </select>
        <input
          type="text"
          value={favouriteFood}
          onChange={(e) => setFavouriteFood(e.target.value)}
          placeholder="Filter by ordered dish (e.g. Karahi)"
          className="px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 text-white"
        />
        <input
          type="number"
          min={0}
          value={minOrders}
          onChange={(e) => setMinOrders(e.target.value)}
          placeholder="Min orders (e.g. 2)"
          className="px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 font-mono text-white"
        />
        <input
          type="number"
          min={0}
          value={minSpending}
          onChange={(e) => setMinSpending(e.target.value)}
          placeholder="Min total spending (PKR)"
          className="px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 font-mono text-white"
        />
        <input
          type="number"
          min={1}
          value={lastOrderDays}
          onChange={(e) => setLastOrderDays(e.target.value)}
          placeholder="Ordered in last N days"
          className="px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 font-mono text-white"
        />
        <div className="flex gap-2">
          <input
            type="date"
            value={registeredFrom}
            onChange={(e) => setRegisteredFrom(e.target.value)}
            title="Registered since"
            className="flex-1 px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 text-white"
          />
          <button
            type="button"
            onClick={() => {
              setSearch("");
              setSegment("all");
              setMembership("all");
              setMinOrders("");
              setMinSpending("");
              setLastOrderDays("");
              setFavouriteFood("");
              setRegisteredFrom("");
            }}
            className="px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/15 text-[#E7DCCB] hover:text-white shrink-0"
          >
            Reset
          </button>
        </div>
      </div>

      {/* Directory Table */}
      <div className="overflow-x-auto rounded-xl bg-[#171717] border border-white/10">
        <table className="w-full text-xs">
          <thead>
            <tr className="text-left text-[#E7DCCB]/60 border-b border-white/10">
              <th className="p-3.5">Customer ID</th>
              <th className="p-3.5">Guest</th>
              <th className="p-3.5">Tier & Segments</th>
              <th className="p-3.5 text-right">Orders</th>
              <th className="p-3.5 text-right">Total Spend</th>
              <th className="p-3.5 text-right">Points</th>
              <th className="p-3.5">Last Order</th>
              <th className="p-3.5 text-right">Profile</th>
            </tr>
          </thead>
          <tbody>
            {loading && customers.length === 0 ? (
              <tr>
                <td colSpan={8} className="p-6 text-center text-[#E7DCCB]/60">
                  Loading customer directory...
                </td>
              </tr>
            ) : customers.length === 0 ? (
              <tr>
                <td colSpan={8} className="p-6 text-center text-[#E7DCCB]/60">
                  No customer profiles match the selected filters.
                </td>
              </tr>
            ) : (
              customers.map((c) => (
                <tr
                  key={c.id}
                  className="border-b border-white/5 hover:bg-white/[0.02]"
                >
                  <td className="p-3.5 font-mono text-[#D4A64A]">
                    {c.customer_code}
                  </td>
                  <td className="p-3.5">
                    <div className="font-semibold text-white">
                      {c.full_name}
                    </div>
                    <div className="text-[11px] text-[#E7DCCB]/60">
                      {c.email || "Guest"} ·{" "}
                      <span className="font-mono">{c.phone}</span>
                    </div>
                  </td>
                  <td className="p-3.5">
                    <div className="font-semibold text-[#D4A64A]">
                      {c.membership_level}
                    </div>
                    <div className="text-[11px] text-[#E7DCCB]/60">
                      {c.segments
                        .map(
                          (s) =>
                            SEGMENT_LABELS[s]?.replace(" Customers", "") || s,
                        )
                        .join(" ·") || "Standard"}
                    </div>
                  </td>
                  <td className="p-3.5 text-right font-mono tabular-nums text-white">
                    {c.total_orders}
                  </td>
                  <td className="p-3.5 text-right font-mono tabular-nums text-[#D4A64A] font-semibold">
                    {formatPKR(c.total_spending)}
                  </td>
                  <td className="p-3.5 text-right font-mono tabular-nums text-white">
                    {c.loyalty_points}
                  </td>
                  <td className="p-3.5 font-mono text-[#E7DCCB]/75">
                    {c.last_order_at ? c.last_order_at.slice(0, 10) : "Never"}
                  </td>
                  <td className="p-3.5 text-right">
                    <button
                      type="button"
                      onClick={() => openProfile(c.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0B0B0B] border border-white/15 hover:border-[#D4A64A] text-white shrink-0 whitespace-nowrap"
                    >
                      <Eye className="w-3.5 h-3.5" /> 360° View
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Full 360° Customer Profile Drawer */}
      {detail && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-black/80"
            onClick={() => setDetail(null)}
          />
          <div className="relative z-10 w-full max-w-4xl bg-[#0B0B0B] border-l border-white/15 h-full overflow-y-auto p-6 sm:p-8 space-y-6">
            <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-5">
              <div>
                <p className="font-mono text-xs text-[#D4A64A]">
                  {detail.profile.customer_code} ·{" "}
                  {detail.profile.membership_level} Member · Joined{""}
                  {detail.profile.created_at.slice(0, 10)}
                </p>
                <h3 className="font-display text-2xl font-bold text-white mt-1">
                  {detail.profile.full_name}
                </h3>
                <p className="text-xs text-[#E7DCCB]/75 mt-1 font-mono">
                  {detail.profile.email || "No email"} · {detail.profile.phone}{" "}
                  ·{""}
                  {detail.profile.marketing_consent
                    ? "Marketing Opted-In"
                    : "Marketing Opted-Out"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetail(null)}
                className="p-2 rounded-lg bg-[#171717] border border-white/15 text-[#E7DCCB] hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Key Stats Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="p-4 rounded-xl bg-[#171717] border border-white/10">
                <span className="text-[#E7DCCB]/60">Total Orders</span>
                <div className="font-mono text-xl font-bold text-white tabular-nums mt-1">
                  {detail.profile.total_orders}
                </div>
              </div>
              <div className="p-4 rounded-xl bg-[#171717] border border-white/10">
                <span className="text-[#E7DCCB]/60">Total Spending</span>
                <div className="font-mono text-xl font-bold text-[#D4A64A] tabular-nums mt-1">
                  {formatPKR(detail.profile.total_spending)}
                </div>
              </div>
              <div className="p-4 rounded-xl bg-[#171717] border border-white/10">
                <span className="text-[#E7DCCB]/60">Avg Order Value</span>
                <div className="font-mono text-xl font-bold text-white tabular-nums mt-1">
                  {formatPKR(detail.profile.average_order_value)}
                </div>
              </div>
              <div className="p-4 rounded-xl bg-[#171717] border border-white/10">
                <span className="text-[#E7DCCB]/60">Loyalty Balance</span>
                <div className="font-mono text-xl font-bold text-[#D4A64A] tabular-nums mt-1">
                  {detail.profile.loyalty_points} pts
                </div>
              </div>
            </div>

            {/* Favourites, Addresses & Payment Preferences */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div className="p-4 rounded-xl bg-[#171717] border border-white/10 space-y-2">
                <h4 className="font-semibold text-[#D4A64A]">
                  Favourite Dishes
                </h4>
                {detail.favouriteItems.length === 0 ? (
                  <p className="text-[#E7DCCB]/60">No dishes ordered yet.</p>
                ) : (
                  detail.favouriteItems.map((fi) => (
                    <div
                      key={fi.name}
                      className="flex justify-between text-[#E7DCCB]"
                    >
                      <span className="truncate">{fi.name}</span>
                      <span className="font-mono text-white shrink-0">
                        {fi.total_qty}×
                      </span>
                    </div>
                  ))
                )}
              </div>

              <div className="p-4 rounded-xl bg-[#171717] border border-white/10 space-y-2">
                <h4 className="font-semibold text-[#D4A64A]">
                  Favourite Categories & Pay
                </h4>
                {detail.favouriteCategories.map((fc) => (
                  <div
                    key={fc.category_name}
                    className="flex justify-between text-[#E7DCCB]"
                  >
                    <span>{fc.category_name}</span>
                    <span className="font-mono">{fc.total_qty} items</span>
                  </div>
                ))}
                <div className="pt-2 border-t border-white/10">
                  <span className="text-[#E7DCCB]/60 block">
                    Payment Methods:
                  </span>
                  {detail.paymentPreferences.length === 0 ? (
                    <span className="text-[#E7DCCB]/60">None</span>
                  ) : (
                    detail.paymentPreferences.map((pp) => (
                      <div
                        key={pp.payment_method}
                        className="flex justify-between font-mono text-white"
                      >
                        <span className="uppercase">{pp.payment_method}</span>
                        <span>{pp.count}×</span>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="p-4 rounded-xl bg-[#171717] border border-white/10 space-y-2">
                <h4 className="font-semibold text-[#D4A64A]">
                  Delivery Addresses
                </h4>
                {detail.savedAddresses.length === 0 &&
                detail.orderAddresses.length === 0 ? (
                  <p className="text-[#E7DCCB]/60">
                    No delivery addresses recorded.
                  </p>
                ) : (
                  <>
                    {detail.savedAddresses.map((a) => (
                      <div key={a.id} className="text-[#E7DCCB]">
                        <strong className="text-white">
                          {a.address_title}:
                        </strong>
                        {""}
                        {a.complete_address}, {a.city}
                      </div>
                    ))}
                    {detail.orderAddresses.map((oa, i) => (
                      <div key={i} className="text-[#E7DCCB]/80">
                        {oa.street}, {oa.city}
                      </div>
                    ))}
                  </>
                )}
              </div>
            </div>

            {/* Admin Notes, Birthday & Point Adjustment */}
            <form
              onSubmit={handleUpdateCustomer}
              className="p-5 rounded-xl bg-[#171717] border border-white/10 grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs"
            >
              <div className="sm:col-span-2">
                <label className="block text-[#E7DCCB]/70 mb-1">
                  Admin CRM Notes
                </label>
                <input
                  type="text"
                  value={notesDraft}
                  onChange={(e) => setNotesDraft(e.target.value)}
                  placeholder="Guest spice preference, VIP handling..."
                  className="w-full px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 text-white"
                />
              </div>
              <div>
                <label className="block text-[#E7DCCB]/70 mb-1">
                  Birthday (YYYY-MM-DD)
                </label>
                <input
                  type="date"
                  value={dobDraft}
                  onChange={(e) => setDobDraft(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 text-white"
                />
              </div>
              <div>
                <label className="block text-[#E7DCCB]/70 mb-1">
                  Adjust Points (+/-)
                </label>
                <input
                  type="number"
                  value={pointsDelta}
                  onChange={(e) => setPointsDelta(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 font-mono text-white"
                />
              </div>
              {pointsDelta !== 0 && (
                <div className="sm:col-span-3">
                  <input
                    type="text"
                    required
                    value={pointsReason}
                    onChange={(e) => setPointsReason(e.target.value)}
                    placeholder="Reason for manual loyalty adjustment (logged in ledger)"
                    className="w-full px-3 py-2 rounded-lg bg-[#0B0B0B] border border-[#D4A64A]/40 text-white"
                  />
                </div>
              )}
              <div
                className={
                  pointsDelta !== 0
                    ? "sm:col-span-1 flex items-end"
                    : "sm:col-span-4 flex justify-end"
                }
              >
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#B5121B] text-white font-semibold"
                >
                  Save Profile Updates
                </button>
              </div>
            </form>

            {/* Full Order History */}
            <div className="p-5 rounded-xl bg-[#171717] border border-white/10 space-y-3">
              <h4 className="font-display text-lg font-semibold text-white">
                Complete Order History ({detail.orders.length})
              </h4>
              {detail.orders.length === 0 ? (
                <p className="text-xs text-[#E7DCCB]/60">No orders found.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="text-left text-[#E7DCCB]/60 border-b border-white/10">
                        <th className="py-2">Order #</th>
                        <th className="py-2">Date</th>
                        <th className="py-2">Items Summary</th>
                        <th className="py-2">Payment</th>
                        <th className="py-2">Status</th>
                        <th className="py-2 text-right">Total</th>
                        <th className="py-2 text-right">Details</th>
                      </tr>
                    </thead>
                    <tbody>
                      {detail.orders.map((o) => (
                        <tr key={o.id} className="border-b border-white/5">
                          <td className="py-2.5 font-mono text-[#D4A64A]">
                            {o.order_number}
                          </td>
                          <td className="py-2.5 font-mono text-[#E7DCCB]/75">
                            {o.created_at.slice(0, 10)}
                          </td>
                          <td className="py-2.5 text-white max-w-xs truncate">
                            {(o.items || [])
                              .map(
                                (it) =>
                                  `${it.quantity}× ${it.product_name} (${it.selected_variant})`,
                              )
                              .join(",")}
                          </td>
                          <td className="py-2.5 uppercase font-mono text-[#E7DCCB]/80">
                            {o.payment_method} · {o.payment_status}
                          </td>
                          <td className="py-2.5 text-white">
                            {o.order_status}
                          </td>
                          <td className="py-2.5 text-right font-mono tabular-nums text-[#D4A64A]">
                            {formatPKR(o.total_amount)}
                          </td>
                          <td className="py-2.5 text-right">
                            <button
                              type="button"
                              onClick={() => setInspectOrder(o)}
                              className="px-2.5 py-1 rounded bg-[#0B0B0B] border border-white/15 text-white"
                            >
                              Open
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Reservations, Loyalty Ledger & Feedback */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="p-5 rounded-xl bg-[#171717] border border-white/10 space-y-2.5">
                <h4 className="font-semibold text-white">Loyalty Ledger</h4>
                {detail.loyaltyTransactions.length === 0 ? (
                  <p className="text-[#E7DCCB]/60">
                    No point transactions yet.
                  </p>
                ) : (
                  detail.loyaltyTransactions.slice(0, 10).map((lt) => (
                    <div
                      key={lt.id}
                      className="flex justify-between gap-2 border-b border-white/5 pb-1.5"
                    >
                      <div>
                        <div className="text-[#E7DCCB]">{lt.description}</div>
                        <div className="text-[11px] font-mono text-[#E7DCCB]/50">
                          {lt.created_at.slice(0, 16)}
                        </div>
                      </div>
                      <span
                        className={`font-mono font-bold shrink-0 ${
                          lt.points >= 0 ? "text-[#D4A64A]" : "text-[#B5121B]"
                        }`}
                      >
                        {lt.points >= 0 ? `+${lt.points}` : lt.points}
                      </span>
                    </div>
                  ))
                )}
              </div>

              <div className="p-5 rounded-xl bg-[#171717] border border-white/10 space-y-2.5">
                <h4 className="font-semibold text-white">
                  Reservations ({detail.reservations.length}) & Feedback (
                  {detail.feedback.length + detail.complaints.length})
                </h4>
                {detail.reservations.map((r) => (
                  <div
                    key={r.id}
                    className="flex justify-between border-b border-white/5 pb-1.5"
                  >
                    <span className="font-mono text-[#D4A64A]">
                      {r.reference_code} · {r.reservation_date}{" "}
                      {r.reservation_time} ({r.guests}p)
                    </span>
                    <span className="text-white">{r.reservation_status}</span>
                  </div>
                ))}
                {detail.feedback.map((f) => (
                  <div key={f.id} className="border-b border-white/5 pb-1.5">
                    <span className="text-[#D4A64A] font-mono">
                      {f.feedback_type?.toUpperCase()} {f.rating}★:
                    </span>
                    {""}
                    <span className="text-[#E7DCCB]">{f.review_text}</span>
                  </div>
                ))}
                {detail.complaints.map((cp) => (
                  <div key={cp.id} className="border-b border-white/5 pb-1.5">
                    <span className="text-[#B5121B] font-mono uppercase">
                      COMPLAINT ({cp.complaint_status}):
                    </span>
                    {""}
                    <span className="text-white">{cp.subject}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {inspectOrder && (
            <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
              <div
                className="fixed inset-0 bg-black/80"
                onClick={() => setInspectOrder(null)}
              />
              <div className="relative z-10 w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-[#171717] border border-[#D4A64A]/40 p-6 space-y-4 text-xs">
                <div className="flex justify-between items-center border-b border-white/10 pb-3">
                  <div>
                    <div className="font-mono text-sm font-bold text-[#D4A64A]">
                      {inspectOrder.order_number}
                    </div>
                    <div className="text-[#E7DCCB]/70">
                      {inspectOrder.created_at}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setInspectOrder(null)}
                    className="text-white font-semibold"
                  >
                    Close
                  </button>
                </div>
                <div className="space-y-2">
                  {(inspectOrder.items || []).map((it) => (
                    <div
                      key={it.id}
                      className="flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-2">
                        <DishImage
                          src={it.image_url}
                          alt={it.product_name}
                          className="w-9 h-9 rounded object-cover"
                        />
                        <span className="text-white">
                          {it.quantity} × {it.product_name} (
                          {it.selected_variant})
                        </span>
                      </div>
                      <span className="font-mono text-[#D4A64A]">
                        {formatPKR(it.total_price)}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="border-t border-white/10 pt-3 space-y-1 font-mono">
                  <div className="flex justify-between text-[#E7DCCB]">
                    <span>Subtotal</span>
                    <span>{formatPKR(inspectOrder.subtotal)}</span>
                  </div>
                  {inspectOrder.discount_amount > 0 && (
                    <div className="flex justify-between text-[#D4A64A]">
                      <span>Coupon ({inspectOrder.coupon_code})</span>
                      <span>-{formatPKR(inspectOrder.discount_amount)}</span>
                    </div>
                  )}
                  {(inspectOrder.loyalty_discount_amount ?? 0) > 0 && (
                    <div className="flex justify-between text-[#D4A64A]">
                      <span>
                        Loyalty ({inspectOrder.loyalty_points_redeemed} pts)
                      </span>
                      <span>
                        -{formatPKR(inspectOrder.loyalty_discount_amount ?? 0)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between text-sm font-bold text-white pt-1">
                    <span>Grand Total</span>
                    <span className="text-[#D4A64A]">
                      {formatPKR(inspectOrder.total_amount)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// 3. Customer Segmentation Configuration
export function CrmSegmentationSection({
  onNavigateCustomers,
  showToast,
}: {
  onNavigateCustomers: () => void;
  showToast: (msg: string) => void;
}) {
  const [rules, setRules] = useState<SegmentationRules | null>(null);
  const [counts, setCounts] = useState<
    { segment_key: string; count: number }[]
  >([]);

  const load = useCallback(async () => {
    const res = await apiFetch<{
      rules: SegmentationRules;
      counts: { segment_key: string; count: number }[];
    }>("/api/admin/crm/segmentation");
    setRules(res.rules);
    setCounts(res.counts);
  }, []);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  if (!rules) {
    return (
      <div className="p-8 text-sm text-[#E7DCCB]/70">
        Loading segmentation rules...
      </div>
    );
  }

  const countMap = new Map(counts.map((c) => [c.segment_key, c.count]));

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <p className="text-xs uppercase tracking-widest text-[#D4A64A]">
          Dynamic Activity Rules
        </p>
        <h2 className="font-display text-2xl font-bold text-white">
          Customer Segmentation
        </h2>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
        {Object.entries(SEGMENT_LABELS).map(([key, label]) => (
          <div
            key={key}
            className="p-5 rounded-xl bg-[#171717] border border-white/10"
          >
            <div className="text-xs text-[#E7DCCB]/70">{label}</div>
            <div className="font-mono text-2xl font-bold text-[#D4A64A] tabular-nums mt-1">
              {countMap.get(key) ?? 0}
            </div>
          </div>
        ))}
      </div>

      <form
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            await apiFetch("/api/admin/crm/segmentation", {
              method: "PATCH",
              body: JSON.stringify(rules),
            });
            await load();
            showToast(
              "Segmentation rules updated & all customers re-segmented.",
            );
          } catch (err) {
            showToast(
              err instanceof Error
                ? err.message
                : "Unable to save segmentation rules.",
            );
          }
        }}
        className="p-6 rounded-xl bg-[#171717] border border-white/10 space-y-5"
      >
        <div className="flex items-center gap-2 text-sm font-semibold text-white">
          <Filter className="w-4 h-4 text-[#D4A64A]" /> Configurable
          Segmentation Thresholds
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="block text-[#E7DCCB] mb-1">
              New Customer Window (Days)
            </label>
            <input
              type="number"
              min={1}
              value={rules.new_customer_days}
              onChange={(e) =>
                setRules({
                  ...rules,
                  new_customer_days: Number(e.target.value),
                })
              }
              className="w-full px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 font-mono text-white"
            />
          </div>
          <div>
            <label className="block text-[#E7DCCB] mb-1">
              Regular Customer Min Orders
            </label>
            <input
              type="number"
              min={1}
              value={rules.regular_min_orders}
              onChange={(e) =>
                setRules({
                  ...rules,
                  regular_min_orders: Number(e.target.value),
                })
              }
              className="w-full px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 font-mono text-white"
            />
          </div>
          <div>
            <label className="block text-[#E7DCCB] mb-1">
              Loyal Customer Min Orders
            </label>
            <input
              type="number"
              min={2}
              value={rules.loyal_min_orders}
              onChange={(e) =>
                setRules({ ...rules, loyal_min_orders: Number(e.target.value) })
              }
              className="w-full px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 font-mono text-white"
            />
          </div>
          <div>
            <label className="block text-[#E7DCCB] mb-1">
              High-Spending Threshold (PKR)
            </label>
            <input
              type="number"
              min={500}
              value={rules.high_spending_min_pkr}
              onChange={(e) =>
                setRules({
                  ...rules,
                  high_spending_min_pkr: Number(e.target.value),
                })
              }
              className="w-full px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 font-mono text-white"
            />
          </div>
          <div>
            <label className="block text-[#E7DCCB] mb-1">
              Inactive Threshold (Days Since Last Order)
            </label>
            <input
              type="number"
              min={7}
              value={rules.inactive_days}
              onChange={(e) =>
                setRules({ ...rules, inactive_days: Number(e.target.value) })
              }
              className="w-full px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 font-mono text-white"
            />
          </div>
        </div>
        <div className="flex flex-wrap gap-3">
          <button
            type="submit"
            className="px-5 py-2.5 rounded-lg bg-[#B5121B] text-white text-xs font-semibold"
          >
            Save & Recalculate Segments
          </button>
          <button
            type="button"
            onClick={onNavigateCustomers}
            className="px-4 py-2.5 rounded-lg bg-[#0B0B0B] border border-white/15 text-xs text-[#D4A64A] font-semibold"
          >
            Filter Customers by Segment
          </button>
        </div>
      </form>
    </div>
  );
}

// 5. Loyalty & Rewards Management
export function CrmLoyaltySection({
  showToast,
}: {
  showToast: (msg: string) => void;
}) {
  const [settings, setSettings] = useState<LoyaltySettings | null>(null);
  const [transactions, setTransactions] = useState<
    (LoyaltyTransaction & { full_name: string; email: string })[]
  >([]);
  const [tiers, setTiers] = useState<
    { membership_level: string; count: number; total_points: number }[]
  >([]);

  const load = useCallback(async () => {
    const res = await apiFetch<{
      settings: LoyaltySettings;
      transactions: (LoyaltyTransaction & {
        full_name: string;
        email: string;
      })[];
      tierDistribution: {
        membership_level: string;
        count: number;
        total_points: number;
      }[];
    }>("/api/admin/crm/loyalty");
    setSettings(res.settings);
    setTransactions(res.transactions);
    setTiers(res.tierDistribution);
  }, []);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  if (!settings) {
    return (
      <div className="p-8 text-sm text-[#E7DCCB]/70">
        Loading loyalty program...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs uppercase tracking-widest text-[#D4A64A]">
          Rewards Architecture
        </p>
        <h2 className="font-display text-2xl font-bold text-white">
          Loyalty & Membership Tiers
        </h2>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {["Bronze", "Silver", "Gold", "VIP"].map((lvl) => {
          const found = tiers.find((t) => t.membership_level === lvl);
          return (
            <div
              key={lvl}
              className="p-5 rounded-xl bg-[#171717] border border-white/10"
            >
              <div className="flex items-center justify-between text-xs text-[#E7DCCB]/70">
                <span>{lvl} Tier</span>
                <Award className="w-4 h-4 text-[#D4A64A]" />
              </div>
              <div className="font-mono text-2xl font-bold text-white tabular-nums mt-1.5">
                {found?.count ?? 0} guests
              </div>
              <div className="font-mono text-xs text-[#D4A64A] mt-0.5">
                {found?.total_points ?? 0} active pts
              </div>
            </div>
          );
        })}
      </div>

      <form
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            await apiFetch("/api/admin/crm/loyalty", {
              method: "PATCH",
              body: JSON.stringify(settings),
            });
            await load();
            showToast(
              "Loyalty rules saved & customer membership tiers recalculated.",
            );
          } catch (err) {
            showToast(
              err instanceof Error
                ? err.message
                : "Unable to save loyalty rules.",
            );
          }
        }}
        className="p-6 rounded-xl bg-[#171717] border border-white/10 space-y-4"
      >
        <h3 className="font-display text-lg font-semibold text-white">
          Configurable Earning & Tier Rules
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div>
            <label className="block text-[#E7DCCB]/80 mb-1">
              Points per Rs. 100 Spent
            </label>
            <input
              type="number"
              min={1}
              value={settings.points_per_100_pkr}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  points_per_100_pkr: Number(e.target.value),
                })
              }
              className="w-full px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 font-mono text-white"
            />
          </div>
          <div>
            <label className="block text-[#E7DCCB]/80 mb-1">
              Redemption Value (PKR / pt)
            </label>
            <input
              type="number"
              min={1}
              value={settings.point_redemption_value_pkr}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  point_redemption_value_pkr: Number(e.target.value),
                })
              }
              className="w-full px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 font-mono text-white"
            />
          </div>
          <div>
            <label className="block text-[#E7DCCB]/80 mb-1">
              Min Points to Redeem
            </label>
            <input
              type="number"
              min={1}
              value={settings.min_redeem_points}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  min_redeem_points: Number(e.target.value),
                })
              }
              className="w-full px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 font-mono text-white"
            />
          </div>
          <div>
            <label className="block text-[#E7DCCB]/80 mb-1">
              Max Discount Cap (%)
            </label>
            <input
              type="number"
              min={5}
              max={100}
              value={settings.max_redeem_percent}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  max_redeem_percent: Number(e.target.value),
                })
              }
              className="w-full px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 font-mono text-white"
            />
          </div>
          <div>
            <label className="block text-[#E7DCCB]/80 mb-1">
              Birthday Bonus Pts
            </label>
            <input
              type="number"
              min={0}
              value={settings.birthday_bonus_points}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  birthday_bonus_points: Number(e.target.value),
                })
              }
              className="w-full px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 font-mono text-white"
            />
          </div>
          <div>
            <label className="block text-[#E7DCCB]/80 mb-1">
              Returning Customer Bonus Pts
            </label>
            <input
              type="number"
              min={0}
              value={settings.returning_bonus_points}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  returning_bonus_points: Number(e.target.value),
                })
              }
              className="w-full px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 font-mono text-white"
            />
          </div>
          <div>
            <label className="block text-[#E7DCCB]/80 mb-1">
              Gold Min Spend (PKR)
            </label>
            <input
              type="number"
              min={0}
              value={settings.gold_min_spending}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  gold_min_spending: Number(e.target.value),
                })
              }
              className="w-full px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 font-mono text-white"
            />
          </div>
          <div>
            <label className="block text-[#E7DCCB]/80 mb-1">
              VIP Min Spend (PKR)
            </label>
            <input
              type="number"
              min={0}
              value={settings.vip_min_spending}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  vip_min_spending: Number(e.target.value),
                })
              }
              className="w-full px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 font-mono text-white"
            />
          </div>
        </div>
        <button
          type="submit"
          className="px-5 py-2.5 rounded-lg bg-[#B5121B] text-white text-xs font-semibold"
        >
          Save Loyalty Configuration
        </button>
      </form>

      <div className="p-6 rounded-xl bg-[#171717] border border-white/10 space-y-3">
        <h3 className="font-display text-lg font-semibold text-white">
          Loyalty Points Ledger
        </h3>
        {transactions.length === 0 ? (
          <p className="text-xs text-[#E7DCCB]/60">
            No loyalty transactions recorded yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-[#E7DCCB]/60 border-b border-white/10">
                  <th className="py-2">Date</th>
                  <th className="py-2">Customer</th>
                  <th className="py-2">Type</th>
                  <th className="py-2">Description</th>
                  <th className="py-2 text-right">Points</th>
                </tr>
              </thead>
              <tbody>
                {transactions.map((t) => (
                  <tr key={t.id} className="border-b border-white/5">
                    <td className="py-2 font-mono text-[#E7DCCB]/70">
                      {t.created_at.slice(0, 16)}
                    </td>
                    <td className="py-2 text-white">{t.full_name}</td>
                    <td className="py-2 font-mono text-[#D4A64A]">
                      {t.transaction_type}
                    </td>
                    <td className="py-2 text-[#E7DCCB]">{t.description}</td>
                    <td
                      className={`py-2 text-right font-mono font-bold tabular-nums ${
                        t.points >= 0 ? "text-[#D4A64A]" : "text-[#B5121B]"
                      }`}
                    >
                      {t.points >= 0 ? `+${t.points}` : t.points}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

// 6. Personalized Promotions & Coupons
export function CrmPromotionsSection({
  products,
  categories,
  showToast,
}: {
  products: Product[];
  categories: Category[];
  showToast: (msg: string) => void;
}) {
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [customers, setCustomers] = useState<CrmCustomerListItem[]>([]);

  const [code, setCode] = useState("");
  const [title, setTitle] = useState("");
  const [discountType, setDiscountType] = useState<"percentage" | "fixed">(
    "percentage",
  );
  const [discountValue, setDiscountValue] = useState(15);
  const [minOrder, setMinOrder] = useState(1000);
  const [expiresAt, setExpiresAt] = useState("2027-12-31");
  const [usageLimit, setUsageLimit] = useState("");
  const [perCustomerLimit, setPerCustomerLimit] = useState(1);
  const [eligibilityType, setEligibilityType] = useState("all");
  const [targetCustomerId, setTargetCustomerId] = useState("");
  const [targetProductId, setTargetProductId] = useState("");
  const [targetCategoryId, setTargetCategoryId] = useState("");

  const load = useCallback(async () => {
    const [cp, custs] = await Promise.all([
      apiFetch<Coupon[]>("/api/admin/crm/coupons"),
      apiFetch<CrmCustomerListItem[]>("/api/admin/crm/customers"),
    ]);
    setCoupons(cp);
    setCustomers(custs);
  }, []);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch("/api/admin/crm/coupons", {
        method: "POST",
        body: JSON.stringify({
          code,
          title: title || code,
          discount_type: discountType,
          discount_value: discountValue,
          minimum_order_amount: minOrder,
          expiry_date: expiresAt || null,
          usage_limit: usageLimit ? Number(usageLimit) : null,
          per_customer_limit: perCustomerLimit,
          eligibility_type: eligibilityType,
          target_customer_id:
            eligibilityType === "specific_customer" && targetCustomerId
              ? targetCustomerId
              : null,
          target_product_id:
            eligibilityType === "category_dish" && targetProductId
              ? Number(targetProductId)
              : null,
          target_category_id:
            eligibilityType === "category_dish" && targetCategoryId
              ? Number(targetCategoryId)
              : null,
        }),
      });
      setCode("");
      setTitle("");
      showToast("Personalized CRM offer created & enforced.");
      await load();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Unable to create coupon.",
      );
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs uppercase tracking-widest text-[#D4A64A]">
          Targeted Offers Engine
        </p>
        <h2 className="font-display text-2xl font-bold text-white">
          Coupons & Personalized Discounts
        </h2>
      </div>

      <form
        onSubmit={handleCreate}
        className="p-6 rounded-xl bg-[#171717] border border-white/10 space-y-4 text-xs"
      >
        <div className="flex items-center gap-2 text-sm font-semibold text-white">
          <Tag className="w-4 h-4 text-[#D4A64A]" /> Create Targeted Coupon /
          Offer
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          <input
            type="text"
            required
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="Code (e.g. VIP20)"
            className="px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 font-mono text-white uppercase"
          />
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Offer Title (e.g. VIP Treat)"
            className="px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 text-white"
          />
          <select
            value={discountType}
            onChange={(e) =>
              setDiscountType(e.target.value as "percentage" | "fixed")
            }
            className="px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 text-white"
          >
            <option value="percentage">% Percentage Off</option>
            <option value="fixed">PKR Fixed Discount</option>
          </select>
          <input
            type="number"
            min={1}
            required
            value={discountValue}
            onChange={(e) => setDiscountValue(Number(e.target.value))}
            placeholder="Value"
            className="px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 font-mono text-white"
          />
          <input
            type="number"
            min={0}
            value={minOrder}
            onChange={(e) => setMinOrder(Number(e.target.value))}
            placeholder="Min Order (PKR)"
            className="px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 font-mono text-white"
          />
          <input
            type="number"
            min={1}
            value={usageLimit}
            onChange={(e) => setUsageLimit(e.target.value)}
            placeholder="Total Usage Limit (Optional)"
            className="px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 font-mono text-white"
          />
          <input
            type="number"
            min={0}
            value={perCustomerLimit}
            onChange={(e) => setPerCustomerLimit(Number(e.target.value))}
            placeholder="Uses / Customer (1)"
            className="px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 font-mono text-white"
          />
          <input
            type="date"
            value={expiresAt}
            onChange={(e) => setExpiresAt(e.target.value)}
            className="px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 text-white"
          />
          <select
            value={eligibilityType}
            onChange={(e) => setEligibilityType(e.target.value)}
            className="px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 text-white"
          >
            <option value="all">All Customers</option>
            <option value="new_customer">New / First-Time Order Only</option>
            <option value="returning">Returning Customers</option>
            <option value="gold_plus">Gold & VIP Tiers Only</option>
            <option value="vip">VIP Members Only</option>
            <option value="birthday">Birthday Discount</option>
            <option value="specific_customer">Specific Customer</option>
            <option value="category_dish">Specific Dish or Category</option>
          </select>

          {eligibilityType === "specific_customer" && (
            <select
              required
              value={targetCustomerId}
              onChange={(e) => setTargetCustomerId(e.target.value)}
              className="px-3 py-2 rounded-lg bg-[#0B0B0B] border border-[#D4A64A]/40 text-white"
            >
              <option value="">Select Target Customer...</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.full_name} ({c.email || c.phone})
                </option>
              ))}
            </select>
          )}

          {eligibilityType === "category_dish" && (
            <>
              <select
                value={targetCategoryId}
                onChange={(e) => setTargetCategoryId(e.target.value)}
                className="px-3 py-2 rounded-lg bg-[#0B0B0B] border border-[#D4A64A]/40 text-white"
              >
                <option value="">Any Category</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    Category: {c.name}
                  </option>
                ))}
              </select>
              <select
                value={targetProductId}
                onChange={(e) => setTargetProductId(e.target.value)}
                className="px-3 py-2 rounded-lg bg-[#0B0B0B] border border-[#D4A64A]/40 text-white"
              >
                <option value="">Any Dish</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    Dish: {p.name}
                  </option>
                ))}
              </select>
            </>
          )}
        </div>
        <button
          type="submit"
          className="px-5 py-2.5 rounded-lg bg-[#B5121B] text-white font-semibold"
        >
          Create Personalized Coupon
        </button>
      </form>

      <div className="space-y-2">
        {coupons.map((cp) => (
          <div
            key={cp.id}
            className="p-4 rounded-xl bg-[#171717] border border-white/10 flex flex-wrap items-center justify-between gap-4 text-xs"
          >
            <div>
              <span className="font-mono text-sm font-bold text-[#D4A64A]">
                {cp.code}
              </span>
              <span className="ml-2 text-white font-medium">
                {cp.title || cp.code}
              </span>
              <div className="text-[#E7DCCB]/75 mt-1 font-mono">
                {cp.discount_type === "percentage"
                  ? `${cp.discount_value}% off`
                  : `${formatPKR(cp.discount_value)} off`}
                {""}· Min {formatPKR(cp.minimum_order_amount)} · Eligibility:{" "}
                {cp.eligibility_type || "all"}
                {cp.target_customer_name ? ` (${cp.target_customer_name})` : ""}
                {cp.target_product_name ? ` (${cp.target_product_name})` : ""}
                {cp.target_category_name ? ` (${cp.target_category_name})` : ""}
                {" ·"}Used: {cp.used_count}
                {cp.usage_limit ? `/${cp.usage_limit}` : ""}
              </div>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={async () => {
                  try {
                    await apiFetch(`/api/admin/crm/coupons/${cp.id}`, {
                      method: "PATCH",
                      body: JSON.stringify({ is_active: !cp.is_active }),
                    });
                    await load();
                  } catch (err) {
                    showToast(
                      err instanceof Error
                        ? err.message
                        : "Unable to update coupon.",
                    );
                  }
                }}
                className="px-3 py-1 rounded bg-[#0B0B0B] border border-white/15 text-white"
              >
                {cp.is_active ? "Active" : "Inactive"}
              </button>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await apiFetch(`/api/admin/crm/coupons/${cp.id}`, {
                      method: "DELETE",
                    });
                    await load();
                    showToast("Coupon deleted.");
                  } catch (err) {
                    showToast(
                      err instanceof Error
                        ? err.message
                        : "Unable to delete coupon.",
                    );
                  }
                }}
                className="text-[#E7DCCB]/50 hover:text-[#B5121B]"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// 7. Customer Communications (Email & WhatsApp)
export function CrmCommunicationsSection({
  showToast,
}: {
  showToast: (msg: string) => void;
}) {
  const [data, setData] = useState<{
    providerStatus: {
      emailConfigured: boolean;
      whatsappConfigured: boolean;
      emailProvider: string;
      whatsappProvider: string;
    };
    campaigns: {
      id: number;
      title: string;
      channel: string;
      message_type: string;
      segment_filter: string;
      total_targeted: number;
      sent_count: number;
      skipped_no_consent: number;
      not_configured_count: number;
      failed_count: number;
      status: string;
      created_at: string;
    }[];
    logs: {
      id: number;
      customer_name: string | null;
      channel: string;
      recipient: string;
      status: string;
      error_detail: string;
      created_at: string;
    }[];
    consentStats: {
      total_profiles: number;
      opted_in_marketing: number;
      unsubscribed_count: number;
    };
  } | null>(null);

  const [title, setTitle] = useState("");
  const [channel, setChannel] = useState<"email" | "whatsapp">("email");
  const [messageType, setMessageType] = useState("email_promotion");
  const [segmentFilter, setSegmentFilter] = useState("all");
  const [subject, setSubject] = useState("");
  const [couponCode, setCouponCode] = useState("");
  const [messageBody, setMessageBody] = useState(
    "Assalam-o-Alaikum {name}, enjoy authentic wood-fired Punjabi Karahi at Lazat Restaurant with code {coupon}.",
  );
  const [sending, setSending] = useState(false);

  const load = useCallback(async () => {
    const res = await apiFetch<typeof data>("/api/admin/crm/communications");
    setData(res);
  }, []);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    try {
      const res = await apiFetch<{
        campaign: {
          sent_count: number;
          skipped_no_consent: number;
          not_configured_count: number;
          total_targeted: number;
        };
      }>("/api/admin/crm/communications/send", {
        method: "POST",
        body: JSON.stringify({
          title,
          channel,
          message_type: messageType,
          segment_filter: segmentFilter,
          subject,
          coupon_code: couponCode,
          message_body: messageBody,
        }),
      });
      showToast(
        `Processed ${res.campaign.total_targeted} targets · Sent: ${res.campaign.sent_count}, Skipped (no consent): ${res.campaign.skipped_no_consent}, Unconfigured: ${res.campaign.not_configured_count}`,
      );
      await load();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Failed to dispatch campaign.",
      );
    } finally {
      setSending(false);
    }
  };

  if (!data) {
    return (
      <div className="p-8 text-sm text-[#E7DCCB]/70">
        Loading communication center...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs uppercase tracking-widest text-[#D4A64A]">
          Direct Guest Outreach
        </p>
        <h2 className="font-display text-2xl font-bold text-white">
          Customer Communications
        </h2>
      </div>

      {/* Honest Provider Configuration Status */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
        <div className="p-4 rounded-xl bg-[#171717] border border-white/10">
          <div className="flex items-center justify-between text-[#E7DCCB]/70">
            <span>Email Provider ({data.providerStatus.emailProvider})</span>
            <Mail className="w-4 h-4 text-[#D4A64A]" />
          </div>
          <div
            className={`font-mono font-bold mt-1.5 ${
              data.providerStatus.emailConfigured
                ? "text-emerald-400"
                : "text-[#D4A64A]"
            }`}
          >
            {data.providerStatus.emailConfigured
              ? "Configured & Ready"
              : "Not Configured (RESEND_API_KEY unset)"}
          </div>
        </div>
        <div className="p-4 rounded-xl bg-[#171717] border border-white/10">
          <div className="flex items-center justify-between text-[#E7DCCB]/70">
            <span>WhatsApp Cloud API</span>
            <Send className="w-4 h-4 text-[#D4A64A]" />
          </div>
          <div
            className={`font-mono font-bold mt-1.5 ${
              data.providerStatus.whatsappConfigured
                ? "text-emerald-400"
                : "text-[#D4A64A]"
            }`}
          >
            {data.providerStatus.whatsappConfigured
              ? "Configured & Ready"
              : "Not Configured (WHATSAPP env unset)"}
          </div>
        </div>
        <div className="p-4 rounded-xl bg-[#171717] border border-white/10">
          <span className="text-[#E7DCCB]/70">Marketing Opt-In Status</span>
          <div className="font-mono text-lg font-bold text-white mt-1 tabular-nums">
            {data.consentStats.opted_in_marketing || 0} /{" "}
            {data.consentStats.total_profiles || 0} opted in
          </div>
          <span className="text-[11px] text-[#E7DCCB]/60 font-mono">
            {data.consentStats.unsubscribed_count || 0} unsubscribed (enforced
            automatically)
          </span>
        </div>
      </div>

      <form
        onSubmit={handleSend}
        className="p-6 rounded-xl bg-[#171717] border border-white/10 space-y-4 text-xs"
      >
        <h3 className="font-display text-lg font-semibold text-white">
          Send Campaign / Promotion
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Campaign Title"
            className="px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 text-white"
          />
          <select
            value={channel}
            onChange={(e) => {
              const ch = e.target.value as "email" | "whatsapp";
              setChannel(ch);
              setMessageType(
                ch === "email" ? "email_promotion" : "whatsapp_promotion",
              );
            }}
            className="px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 text-white"
          >
            <option value="email">Email</option>
            <option value="whatsapp">WhatsApp</option>
          </select>
          <select
            value={messageType}
            onChange={(e) => setMessageType(e.target.value)}
            className="px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 text-white"
          >
            <option value="email_promotion">Email Promotion</option>
            <option value="whatsapp_promotion">WhatsApp Promotion</option>
            <option value="special_offer">Special Offer</option>
            <option value="birthday">Birthday Message</option>
            <option value="reengagement">Inactive Re-engagement</option>
          </select>
          <select
            value={segmentFilter}
            onChange={(e) => setSegmentFilter(e.target.value)}
            className="px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 text-white"
          >
            <option value="all">All Customers</option>
            {Object.entries(SEGMENT_LABELS).map(([k, lbl]) => (
              <option key={k} value={k}>
                {lbl}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="Email Subject"
            className="px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 text-white"
          />
          <input
            type="text"
            value={couponCode}
            onChange={(e) => setCouponCode(e.target.value)}
            placeholder="Attach Coupon Code (Optional)"
            className="px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 font-mono text-white uppercase"
          />
        </div>
        <textarea
          rows={3}
          required
          value={messageBody}
          onChange={(e) => setMessageBody(e.target.value)}
          className="w-full px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 text-white"
        />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-[#E7DCCB]/60">
            Supports {"{name}"} & {"{coupon}"}. Never transmits to unsubscribed
            or non-consented customers.
          </span>
          <button
            type="submit"
            disabled={sending}
            className="px-5 py-2.5 rounded-lg bg-[#B5121B] text-white font-semibold"
          >
            {sending ? "Dispatching..." : "Dispatch Campaign"}
          </button>
        </div>
      </form>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="p-5 rounded-xl bg-[#171717] border border-white/10 space-y-3">
          <h3 className="font-display text-lg font-semibold text-white">
            Campaign Dispatch History
          </h3>
          {data.campaigns.length === 0 ? (
            <p className="text-xs text-[#E7DCCB]/60">
              No campaigns dispatched yet.
            </p>
          ) : (
            <div className="space-y-2.5 text-xs">
              {data.campaigns.map((c) => (
                <div
                  key={c.id}
                  className="p-3 rounded-lg bg-[#0B0B0B] border border-white/10 space-y-1"
                >
                  <div className="flex justify-between">
                    <span className="font-semibold text-white">{c.title}</span>
                    <span className="font-mono text-[#D4A64A] uppercase">
                      {c.channel}
                    </span>
                  </div>
                  <div className="font-mono text-[11px] text-[#E7DCCB]/75">
                    Targeted: {c.total_targeted} · Sent: {c.sent_count} · No
                    Consent: {c.skipped_no_consent} · Unconfigured:{" "}
                    {c.not_configured_count}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="p-5 rounded-xl bg-[#171717] border border-white/10 space-y-3">
          <h3 className="font-display text-lg font-semibold text-white">
            Delivery & Consent Logs
          </h3>
          {data.logs.length === 0 ? (
            <p className="text-xs text-[#E7DCCB]/60">
              No communication logs yet.
            </p>
          ) : (
            <div className="space-y-2 max-h-80 overflow-y-auto text-xs">
              {data.logs.map((l) => (
                <div
                  key={l.id}
                  className="p-2.5 rounded bg-[#0B0B0B] border border-white/10 flex justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-white truncate">
                      {l.customer_name || "Guest"} (
                      {l.recipient || "No address"})
                    </div>
                    <div className="text-[11px] text-[#E7DCCB]/60 truncate">
                      {l.error_detail || l.channel}
                    </div>
                  </div>
                  <span className="font-mono text-[11px] text-[#D4A64A] shrink-0">
                    {l.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// 8. Feedback & Complaints Management
export function CrmFeedbackSection({
  showToast,
}: {
  showToast: (msg: string) => void;
}) {
  const [data, setData] = useState<{
    feedbackRows: {
      id: number;
      customer_name: string;
      order_number: string | null;
      feedback_type: string;
      food_rating: number;
      delivery_rating: number | null;
      experience_rating: number;
      review_text: string;
      is_approved: boolean;
      admin_response: string;
      created_at: string;
    }[];
    complaints: {
      id: number;
      customer_name: string;
      order_number: string | null;
      category: string;
      subject: string;
      description: string;
      severity: string;
      complaint_status: "open" | "in_review" | "resolved";
      admin_response: string;
      admin_notified_read: boolean;
      created_at: string;
    }[];
    repeatedProblems: {
      category: string;
      total_count: number;
      open_count: number;
    }[];
    ratingAverages: {
      avg_food_rating: number | null;
      avg_delivery_rating: number | null;
      avg_experience_rating: number | null;
      total_reviews: number;
    };
  } | null>(null);

  const [statusFilter, setStatusFilter] = useState("all");
  const [responseDrafts, setResponseDrafts] = useState<Record<number, string>>(
    {},
  );
  const [contactMessages, setContactMessages] = useState<ContactMessage[]>([]);
  const [contactNotes, setContactNotes] = useState<Record<number, string>>({});

  const load = useCallback(async () => {
    const [res, msgs] = await Promise.all([
      apiFetch<typeof data>(`/api/admin/crm/feedback?status=${statusFilter}`),
      apiFetch<ContactMessage[]>("/api/admin/contact-messages").catch(
        () => [] as ContactMessage[],
      ),
    ]);
    setData(res);
    setContactMessages(Array.isArray(msgs) ? msgs : []);
  }, [statusFilter]);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  if (!data) {
    return (
      <div className="p-8 text-sm text-[#E7DCCB]/70">
        Loading feedback & complaints...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs uppercase tracking-widest text-[#D4A64A]">
          Service Quality Control
        </p>
        <h2 className="font-display text-2xl font-bold text-white">
          Customer Feedback & Complaints
        </h2>
      </div>

      {/* Averages & Repeated Issue Categories */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
        <div className="p-4 rounded-xl bg-[#171717] border border-white/10">
          <span className="text-[#E7DCCB]/70">Avg Food Quality</span>
          <div className="font-mono text-2xl font-bold text-[#D4A64A] mt-1">
            {data.ratingAverages.avg_food_rating ?? "—"} ★
          </div>
        </div>
        <div className="p-4 rounded-xl bg-[#171717] border border-white/10">
          <span className="text-[#E7DCCB]/70">Avg Delivery Speed</span>
          <div className="font-mono text-2xl font-bold text-[#D4A64A] mt-1">
            {data.ratingAverages.avg_delivery_rating ?? "—"} ★
          </div>
        </div>
        <div className="p-4 rounded-xl bg-[#171717] border border-white/10">
          <span className="text-[#E7DCCB]/70">Avg Experience</span>
          <div className="font-mono text-2xl font-bold text-[#D4A64A] mt-1">
            {data.ratingAverages.avg_experience_rating ?? "—"} ★
          </div>
        </div>
        <div className="p-4 rounded-xl bg-[#171717] border border-white/10">
          <span className="text-[#E7DCCB]/70">Verified Reviews</span>
          <div className="font-mono text-2xl font-bold text-white mt-1 tabular-nums">
            {data.ratingAverages.total_reviews}
          </div>
        </div>
      </div>

      {data.repeatedProblems.length > 0 && (
        <div className="p-5 rounded-xl bg-[#171717] border border-white/10 space-y-2.5 text-xs">
          <h3 className="font-semibold text-[#D4A64A]">
            Repeated Issue Breakdown
          </h3>
          <div className="flex flex-wrap gap-4">
            {data.repeatedProblems.map((rp) => (
              <div key={rp.category} className="font-mono text-[#E7DCCB]">
                <span className="text-white font-semibold">{rp.category}:</span>
                {""}
                {rp.total_count} total ({rp.open_count} open)
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Complaints Resolution Queue */}
      <div className="p-6 rounded-xl bg-[#171717] border border-white/10 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-display text-lg font-semibold text-white flex items-center gap-2">
            <MessageSquareWarning className="w-5 h-5 text-[#B5121B]" /> Customer
            Complaints ({data.complaints.length})
          </h3>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-1.5 rounded-lg bg-[#0B0B0B] border border-white/10 text-xs text-white"
          >
            <option value="all">All Statuses</option>
            <option value="open">Open</option>
            <option value="in_review">In Review</option>
            <option value="resolved">Resolved</option>
          </select>
        </div>

        {data.complaints.length === 0 ? (
          <p className="text-xs text-[#E7DCCB]/60">
            No complaints matching filter.
          </p>
        ) : (
          <div className="space-y-3">
            {data.complaints.map((cp) => (
              <div
                key={cp.id}
                className="p-4 rounded-xl bg-[#0B0B0B] border border-white/10 space-y-3 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-semibold text-white">
                      {cp.subject}
                    </span>
                    <span className="text-[#E7DCCB]/65 ml-2">
                      · {cp.category} · {cp.customer_name}{" "}
                      {cp.order_number ? `(${cp.order_number})` : ""}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 font-mono">
                    {!cp.admin_notified_read && (
                      <span className="text-[#B5121B] font-bold">NEW</span>
                    )}
                    <span className="text-[#D4A64A] uppercase">
                      {cp.complaint_status}
                    </span>
                  </div>
                </div>
                <p className="text-[#E7DCCB]/85">{cp.description}</p>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={responseDrafts[cp.id] ?? cp.admin_response ?? ""}
                    onChange={(e) =>
                      setResponseDrafts({
                        ...responseDrafts,
                        [cp.id]: e.target.value,
                      })
                    }
                    placeholder="Write official response or resolution action..."
                    className="flex-1 min-w-[220px] px-3 py-2 rounded-lg bg-[#171717] border border-white/10 text-white"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await apiFetch(`/api/admin/crm/complaints/${cp.id}`, {
                          method: "PATCH",
                          body: JSON.stringify({
                            complaint_status: "in_review",
                            admin_response:
                              responseDrafts[cp.id] ?? cp.admin_response ?? "",
                          }),
                        });
                        showToast("Complaint marked In Review.");
                        await load();
                      } catch (err) {
                        showToast(
                          err instanceof Error
                            ? err.message
                            : "Unable to update complaint.",
                        );
                      }
                    }}
                    className="px-3.5 py-2 rounded-lg bg-[#171717] border border-white/15 text-white shrink-0"
                  >
                    Mark In Review
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await apiFetch(`/api/admin/crm/complaints/${cp.id}`, {
                          method: "PATCH",
                          body: JSON.stringify({
                            complaint_status: "resolved",
                            admin_response:
                              responseDrafts[cp.id] ?? cp.admin_response ?? "",
                          }),
                        });
                        showToast("Complaint resolved.");
                        await load();
                      } catch (err) {
                        showToast(
                          err instanceof Error
                            ? err.message
                            : "Unable to resolve complaint.",
                        );
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#B5121B] text-white font-semibold shrink-0"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> Resolve
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Website Contact Desk Inquiries */}
      <div className="p-6 rounded-xl bg-[#171717] border border-white/10 space-y-4 text-xs">
        <h3 className="font-display text-lg font-semibold text-white flex items-center gap-2">
          <Mail className="w-5 h-5 text-[#D4A64A]" /> Website Contact Inquiries
          ({contactMessages.length})
        </h3>
        {contactMessages.length === 0 ? (
          <p className="text-[#E7DCCB]/60">
            No guest inquiries submitted from the Contact page yet.
          </p>
        ) : (
          <div className="space-y-3">
            {contactMessages.map((msg) => (
              <div
                key={msg.id}
                className="p-4 rounded-xl bg-[#0B0B0B] border border-white/10 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-semibold text-white">
                      {msg.subject}
                    </span>
                    <span className="text-[#E7DCCB]/65 ml-2">
                      · {msg.name} ({msg.email}
                      {msg.phone ? ` · ${msg.phone}` : ""})
                    </span>
                  </div>
                  <span className="font-mono text-[#D4A64A] uppercase">
                    {msg.status.replace("_", "")}
                  </span>
                </div>
                <p className="text-[#E7DCCB]/85">{msg.message}</p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <input
                    type="text"
                    value={contactNotes[msg.id] ?? msg.admin_notes ?? ""}
                    onChange={(e) =>
                      setContactNotes({
                        ...contactNotes,
                        [msg.id]: e.target.value,
                      })
                    }
                    placeholder="Internal manager note..."
                    className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg bg-[#171717] border border-white/10 text-white"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await apiFetch(
                          `/api/admin/contact-messages/${msg.id}`,
                          {
                            method: "PATCH",
                            body: JSON.stringify({
                              status: "in_progress",
                              admin_notes:
                                contactNotes[msg.id] ?? msg.admin_notes ?? "",
                            }),
                          },
                        );
                        showToast("Inquiry marked In Progress.");
                        await load();
                      } catch (err) {
                        showToast(
                          err instanceof Error
                            ? err.message
                            : "Unable to update inquiry.",
                        );
                      }
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#171717] border border-white/15 text-white shrink-0"
                  >
                    In Progress
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await apiFetch(
                          `/api/admin/contact-messages/${msg.id}`,
                          {
                            method: "PATCH",
                            body: JSON.stringify({
                              status: "resolved",
                              admin_notes:
                                contactNotes[msg.id] ?? msg.admin_notes ?? "",
                            }),
                          },
                        );
                        showToast("Inquiry resolved.");
                        await load();
                      } catch (err) {
                        showToast(
                          err instanceof Error
                            ? err.message
                            : "Unable to resolve inquiry.",
                        );
                      }
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#B5121B] text-white font-semibold shrink-0"
                  >
                    Resolve
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Verified Reviews & Suggestions */}
      <div className="p-6 rounded-xl bg-[#171717] border border-white/10 space-y-3 text-xs">
        <h3 className="font-display text-lg font-semibold text-white">
          Verified Reviews & Suggestions
        </h3>
        {data.feedbackRows.map((r) => (
          <div
            key={r.id}
            className="p-3.5 rounded-lg bg-[#0B0B0B] border border-white/10 flex flex-wrap items-center justify-between gap-4"
          >
            <div>
              <div className="font-mono text-[#D4A64A]">
                {r.customer_name} · {r.feedback_type?.toUpperCase()}{" "}
                {r.order_number ? `(${r.order_number})` : ""} · Food{" "}
                {r.food_rating}★ / Exp {r.experience_rating}★
              </div>
              <p className="text-[#E7DCCB] mt-1">{r.review_text}</p>
            </div>
            <button
              type="button"
              onClick={async () => {
                try {
                  await apiFetch(`/api/admin/crm/feedback/${r.id}`, {
                    method: "PATCH",
                    body: JSON.stringify({ is_approved: !r.is_approved }),
                  });
                  await load();
                } catch (err) {
                  showToast(
                    err instanceof Error
                      ? err.message
                      : "Unable to update review visibility.",
                  );
                }
              }}
              className="px-3 py-1.5 rounded bg-[#171717] border border-white/15 text-white shrink-0"
            >
              {r.is_approved ? "Visible (Hide)" : "Hidden (Approve)"}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

// 9. Customer Analytics Reports with Date Filters
export function CrmAnalyticsSection() {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [data, setData] = useState<{
    newCustomersOverTime: { day: string; count: number }[];
    spendingTrends: {
      day: string;
      orders: number;
      revenue: number;
      avg_order_value: number;
    }[];
    popularDishes: { name: string; total_qty: number; total_revenue: number }[];
    highestSpendingCustomers: {
      id: string;
      full_name: string;
      email: string;
      membership_level: string;
      orders_in_range: number;
      spend_in_range: number;
    }[];
    returningBreakdown: {
      oneTime: number;
      returning: number;
      zeroOrders: number;
    };
    orderFrequency: { bucket: string; customers: number }[];
    averageOrderValue: number;
    totalRevenueInRange: number;
    totalOrdersInRange: number;
  } | null>(null);

  const load = useCallback(async () => {
    const qs = new URLSearchParams();
    if (from) qs.set("from", from);
    if (to) qs.set("to", to);
    const res = await apiFetch<typeof data>(
      `/api/admin/crm/analytics?${qs.toString()}`,
    );
    setData(res);
  }, [from, to]);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  if (!data) {
    return (
      <div className="p-8 text-sm text-[#E7DCCB]/70">
        Loading customer analytics...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-widest text-[#D4A64A]">
            Deep Insights
          </p>
          <h2 className="font-display text-2xl font-bold text-white">
            Customer Analytics & Reports
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <input
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            className="px-3 py-2 rounded-lg bg-[#171717] border border-white/10 text-white"
          />
          <span className="text-[#E7DCCB]/60">to</span>
          <input
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            className="px-3 py-2 rounded-lg bg-[#171717] border border-white/10 text-white"
          />
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
        <div className="p-5 rounded-xl bg-[#171717] border border-white/10">
          <span className="text-[#E7DCCB]/70">Revenue in Range</span>
          <div className="font-mono text-2xl font-bold text-[#D4A64A] tabular-nums mt-1">
            {formatPKR(data.totalRevenueInRange)}
          </div>
        </div>
        <div className="p-5 rounded-xl bg-[#171717] border border-white/10">
          <span className="text-[#E7DCCB]/70">Orders in Range</span>
          <div className="font-mono text-2xl font-bold text-white tabular-nums mt-1">
            {data.totalOrdersInRange}
          </div>
        </div>
        <div className="p-5 rounded-xl bg-[#171717] border border-white/10">
          <span className="text-[#E7DCCB]/70">Average Order Value</span>
          <div className="font-mono text-2xl font-bold text-[#D4A64A] tabular-nums mt-1">
            {formatPKR(data.averageOrderValue)}
          </div>
        </div>
        <div className="p-5 rounded-xl bg-[#171717] border border-white/10">
          <span className="text-[#E7DCCB]/70">Returning vs One-Time</span>
          <div className="font-mono text-xl font-bold text-white tabular-nums mt-1">
            {data.returningBreakdown.returning} /{" "}
            {data.returningBreakdown.oneTime}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
        <div className="p-6 rounded-xl bg-[#171717] border border-white/10 space-y-3">
          <h3 className="font-display text-lg font-semibold text-white flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-[#D4A64A]" /> Spending Trends by
            Day
          </h3>
          {data.spendingTrends.length === 0 ? (
            <p className="text-[#E7DCCB]/60">
              No order activity in selected date range.
            </p>
          ) : (
            data.spendingTrends.map((d) => (
              <div
                key={d.day}
                className="flex justify-between py-1.5 border-b border-white/5 font-mono"
              >
                <span className="text-[#E7DCCB]">{d.day}</span>
                <span className="text-[#D4A64A]">
                  {d.orders} orders · {formatPKR(d.revenue)} (AOV{" "}
                  {formatPKR(d.avg_order_value)})
                </span>
              </div>
            ))
          )}
        </div>

        <div className="p-6 rounded-xl bg-[#171717] border border-white/10 space-y-3">
          <h3 className="font-display text-lg font-semibold text-white">
            Order Frequency Distribution
          </h3>
          {data.orderFrequency.map((f) => (
            <div
              key={f.bucket}
              className="flex justify-between py-1.5 border-b border-white/5 font-mono"
            >
              <span className="text-white">{f.bucket}</span>
              <span className="text-[#D4A64A]">{f.customers} customers</span>
            </div>
          ))}
        </div>

        <div className="p-6 rounded-xl bg-[#171717] border border-white/10 space-y-3">
          <h3 className="font-display text-lg font-semibold text-white">
            Top Spending Customers (Range)
          </h3>
          {data.highestSpendingCustomers.map((c) => (
            <div
              key={c.id}
              className="flex justify-between py-1.5 border-b border-white/5"
            >
              <div>
                <span className="text-white font-medium">{c.full_name}</span>
                <span className="text-[#E7DCCB]/60 ml-2">
                  ({c.membership_level})
                </span>
              </div>
              <span className="font-mono text-[#D4A64A]">
                {c.orders_in_range}× · {formatPKR(c.spend_in_range)}
              </span>
            </div>
          ))}
        </div>

        <div className="p-6 rounded-xl bg-[#171717] border border-white/10 space-y-3">
          <h3 className="font-display text-lg font-semibold text-white">
            Popular Dishes (Range)
          </h3>
          {data.popularDishes.map((d) => (
            <div
              key={d.name}
              className="flex justify-between py-1.5 border-b border-white/5"
            >
              <span className="text-white">{d.name}</span>
              <span className="font-mono text-[#D4A64A]">
                {d.total_qty} sold · {formatPKR(d.total_revenue)}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// 10 & 11. CRM Automations & Audit Log
export function CrmAutomationsSection({
  showToast,
}: {
  showToast: (msg: string) => void;
}) {
  const [data, setData] = useState<{
    birthdaysToday: {
      id: string;
      full_name: string;
      email: string;
      date_of_birth: string;
      membership_level: string;
      bonus_awarded_this_year: boolean;
    }[];
    inactiveCustomers: {
      id: string;
      full_name: string;
      email: string;
      total_orders: number;
      total_spending: number;
      last_order_at: string | null;
      marketing_consent: boolean;
    }[];
    vipCustomers: {
      id: string;
      full_name: string;
      email: string;
      total_orders: number;
      total_spending: number;
      loyalty_points: number;
    }[];
  } | null>(null);
  const [auditLogs, setAuditLogs] = useState<
    {
      id: number;
      admin_email: string;
      action: string;
      target_type: string;
      target_id: string;
      created_at: string;
    }[]
  >([]);

  const load = useCallback(async () => {
    const [auto, logs] = await Promise.all([
      apiFetch<typeof data>("/api/admin/crm/automations"),
      apiFetch<typeof auditLogs>("/api/admin/crm/audit-logs"),
    ]);
    setData(auto);
    setAuditLogs(logs);
  }, []);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  if (!data) {
    return (
      <div className="p-8 text-sm text-[#E7DCCB]/70">
        Loading automations & audit logs...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-widest text-[#D4A64A]">
            Workflows & Compliance
          </p>
          <h2 className="font-display text-2xl font-bold text-white">
            CRM Automations & Audit Log
          </h2>
        </div>
        <button
          type="button"
          onClick={async () => {
            try {
              await apiFetch("/api/admin/crm/automations/sync", {
                method: "POST",
              });
              await load();
              showToast("Full CRM automation evaluation completed.");
            } catch (err) {
              showToast(
                err instanceof Error
                  ? err.message
                  : "Unable to run automation sync.",
              );
            }
          }}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#B5121B] text-white text-xs font-semibold"
        >
          <Sparkles className="w-4 h-4" /> Run VIP & Segment Sync
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
        <div className="p-5 rounded-xl bg-[#171717] border border-white/10 space-y-3">
          <h3 className="font-display text-lg font-semibold text-white flex items-center gap-2">
            <Cake className="w-4 h-4 text-[#D4A64A]" /> Today&apos;s Birthdays (
            {data.birthdaysToday.length})
          </h3>
          {data.birthdaysToday.length === 0 ? (
            <p className="text-[#E7DCCB]/60">
              No guest birthdays matching today&apos;s date.
            </p>
          ) : (
            data.birthdaysToday.map((b) => (
              <div
                key={b.id}
                className="p-3 rounded-lg bg-[#0B0B0B] border border-white/10 flex items-center justify-between gap-3"
              >
                <div>
                  <div className="text-white font-semibold">{b.full_name}</div>
                  <div className="text-[#E7DCCB]/65 font-mono">{b.email}</div>
                </div>
                {b.bonus_awarded_this_year ? (
                  <span className="font-mono text-emerald-400">
                    Bonus Awarded
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await apiFetch(
                          "/api/admin/crm/automations/birthday-bonus",
                          {
                            method: "POST",
                            body: JSON.stringify({ customer_id: b.id }),
                          },
                        );
                        showToast(`Birthday bonus awarded to ${b.full_name}`);
                        await load();
                      } catch (err) {
                        showToast(
                          err instanceof Error
                            ? err.message
                            : "Unable to award birthday bonus.",
                        );
                      }
                    }}
                    className="px-3 py-1.5 rounded bg-[#D4A64A] text-[#0B0B0B] font-semibold"
                  >
                    Award Birthday Bonus
                  </button>
                )}
              </div>
            ))
          )}
        </div>

        <div className="p-5 rounded-xl bg-[#171717] border border-white/10 space-y-3">
          <h3 className="font-display text-lg font-semibold text-white flex items-center gap-2">
            <Layers className="w-4 h-4 text-[#D4A64A]" /> VIP Members (
            {data.vipCustomers.length})
          </h3>
          {data.vipCustomers.length === 0 ? (
            <p className="text-[#E7DCCB]/60">
              No VIP members yet based on current tier thresholds.
            </p>
          ) : (
            data.vipCustomers.map((v) => (
              <div
                key={v.id}
                className="flex justify-between py-1.5 border-b border-white/5 font-mono"
              >
                <span className="text-white">{v.full_name}</span>
                <span className="text-[#D4A64A]">
                  {v.total_orders} orders · {formatPKR(v.total_spending)} ·{" "}
                  {v.loyalty_points} pts
                </span>
              </div>
            ))
          )}
        </div>
      </div>

      <div className="p-5 rounded-xl bg-[#171717] border border-white/10 space-y-3 text-xs">
        <h3 className="font-display text-lg font-semibold text-white flex items-center gap-2">
          <Users className="w-4 h-4 text-[#D4A64A]" /> Inactive Re-Engagement
          Queue ({data.inactiveCustomers.length})
        </h3>
        {data.inactiveCustomers.length === 0 ? (
          <p className="text-[#E7DCCB]/60">
            No customers flagged as inactive under current rules.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="text-left text-[#E7DCCB]/60 border-b border-white/10">
                  <th className="py-2">Customer</th>
                  <th className="py-2">Last Order</th>
                  <th className="py-2 text-right">Orders</th>
                  <th className="py-2 text-right">Spend</th>
                  <th className="py-2 text-right">Consent</th>
                </tr>
              </thead>
              <tbody>
                {data.inactiveCustomers.map((ic) => (
                  <tr key={ic.id} className="border-b border-white/5">
                    <td className="py-2 text-white">
                      {ic.full_name} ({ic.email})
                    </td>
                    <td className="py-2 font-mono text-[#E7DCCB]/70">
                      {ic.last_order_at?.slice(0, 10) || "Never"}
                    </td>
                    <td className="py-2 text-right font-mono text-white">
                      {ic.total_orders}
                    </td>
                    <td className="py-2 text-right font-mono text-[#D4A64A]">
                      {formatPKR(ic.total_spending)}
                    </td>
                    <td className="py-2 text-right font-mono text-[#E7DCCB]">
                      {ic.marketing_consent ? "Opted-In" : "No Consent"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="p-5 rounded-xl bg-[#171717] border border-white/10 space-y-3 text-xs">
        <h3 className="font-display text-lg font-semibold text-white flex items-center gap-2">
          <History className="w-4 h-4 text-[#D4A64A]" /> Security & CRM Audit
          Log
        </h3>
        <div className="max-h-72 overflow-y-auto divide-y divide-white/5 font-mono">
          {auditLogs.map((log) => (
            <div key={log.id} className="py-2 flex justify-between gap-4">
              <div className="text-[#E7DCCB]">
                <span className="text-[#D4A64A]">{log.action}</span> on{""}
                {log.target_type}#{log.target_id} by{""}
                <span className="text-white">{log.admin_email}</span>
              </div>
              <span className="text-[#E7DCCB]/55 shrink-0">
                {log.created_at.slice(0, 16)}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function CrmSecurityBadgeStrip() {
  return (
    <div className="inline-flex items-center gap-1.5 text-[11px] text-[#E7DCCB]/60 font-mono">
      <ShieldCheck className="w-3.5 h-3.5 text-[#D4A64A]" />
      <span>RBAC Protected · No Credentials Exposed</span>
    </div>
  );
}
