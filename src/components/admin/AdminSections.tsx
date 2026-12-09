import {
  AlertTriangle,
  Boxes,
  CheckCircle2,
  Eye,
  Plus,
  Printer,
  RefreshCw,
  Trash2,
  Upload,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { ConfirmDialog } from "../ConfirmDialog";
import { DishImage } from "../DishImage";
import { apiFetch, formatPKR } from "../../lib/api";
import type {
  Category,
  InventoryTransaction,
  Order,
  OrderStatus,
  PaymentStatus,
  Product,
  ProductCustomizationOption,
  RestaurantSettings,
  SpiceLevel,
} from "../../types";

export interface AdminAnalytics {
  totalOrders: number;
  todayOrders: number;
  totalRevenue: number;
  pendingOrders: number;
  totalCustomers: number;
  totalReservations: number;
  bestSellingDishes: {
    name: string;
    total_qty: number;
    total_revenue: number;
  }[];
  dailySales: { day: string; orders: number; revenue: number }[];
  orderTypeBreakdown: { order_type: string; count: number; revenue: number }[];
  paymentMethodBreakdown: {
    payment_method: string;
    count: number;
    revenue: number;
  }[];
  recentOrders: Order[];
}

export interface AdminCustomer {
  id: string;
  name: string;
  email: string;
  phone: string;
  created_at: string;
  order_count: number;
  total_spent: number;
}

export interface BlockedSlot {
  id: number;
  slot_date: string;
  slot_time: string;
  reason: string;
}

export async function uploadAdminImage(
  file: File,
  bucket:
    "product-images" | "gallery-images" | "profile-images" = "product-images",
): Promise<string> {
  const formData = new FormData();
  formData.append("image", file);
  const res = await apiFetch<{ url: string }>(
    `/api/admin/upload?bucket=${bucket}`,
    {
      method: "POST",
      body: formData,
    },
  );
  return res.url;
}

export function OverviewSection({
  analytics,
}: {
  analytics: AdminAnalytics | null;
}) {
  if (!analytics) {
    return (
      <div className="p-8 text-sm text-[#E7DCCB]/70">Loading analytics...</div>
    );
  }

  const maxDailyRev = Math.max(
    1,
    ...analytics.dailySales.map((d) => d.revenue),
  );

  const kpis = [
    { label: "Total Orders", value: analytics.totalOrders.toLocaleString() },
    { label: "Today's Orders", value: analytics.todayOrders.toLocaleString() },
    { label: "Total Revenue", value: formatPKR(analytics.totalRevenue) },
    {
      label: "Pending Orders",
      value: analytics.pendingOrders.toLocaleString(),
    },
    {
      label: "Total Customers",
      value: analytics.totalCustomers.toLocaleString(),
    },
    {
      label: "Total Reservations",
      value: analytics.totalReservations.toLocaleString(),
    },
  ];

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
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
          <h3 className="font-display text-lg font-semibold text-white">
            7-Day Sales Analytics
          </h3>
          {analytics.dailySales.length === 0 ? (
            <p className="text-xs text-[#E7DCCB]/60 py-8 text-center">
              Sales activity will appear here as orders are placed.
            </p>
          ) : (
            <div className="space-y-3">
              {analytics.dailySales.map((d) => (
                <div key={d.day} className="space-y-1">
                  <div className="flex justify-between text-xs font-mono tabular-nums">
                    <span className="text-[#E7DCCB]">{d.day}</span>
                    <span className="text-[#D4A64A]">
                      {d.orders} orders · {formatPKR(d.revenue)}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[#0B0B0B] overflow-hidden">
                    <div
                      className="h-full bg-[#B5121B]"
                      style={{
                        width: `${Math.max(4, (d.revenue / maxDailyRev) * 100)}%`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="p-6 rounded-xl bg-[#171717] border border-white/10 space-y-4">
          <h3 className="font-display text-lg font-semibold text-white">
            Best-Selling Dishes
          </h3>
          {analytics.bestSellingDishes.length === 0 ? (
            <p className="text-xs text-[#E7DCCB]/60 py-8 text-center">
              No dish sales recorded yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-[#E7DCCB]/60 border-b border-white/10">
                    <th className="py-2">Dish</th>
                    <th className="py-2 text-right">Qty</th>
                    <th className="py-2 text-right">Revenue</th>
                  </tr>
                </thead>
                <tbody>
                  {analytics.bestSellingDishes.map((b) => (
                    <tr key={b.name} className="border-b border-white/5">
                      <td className="py-2.5 text-white font-medium">
                        {b.name}
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-[#E7DCCB]">
                        {b.total_qty}
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-[#D4A64A]">
                        {formatPKR(b.total_revenue)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <div className="p-6 rounded-xl bg-[#171717] border border-white/10 space-y-4">
        <h3 className="font-display text-lg font-semibold text-white">
          Recent Orders
        </h3>
        {analytics.recentOrders.length === 0 ? (
          <p className="text-xs text-[#E7DCCB]/60">No orders placed yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-[#E7DCCB]/60 border-b border-white/10">
                  <th className="py-2">Order #</th>
                  <th className="py-2">Customer</th>
                  <th className="py-2">Status</th>
                  <th className="py-2">Payment</th>
                  <th className="py-2 text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                {analytics.recentOrders.map((o) => (
                  <tr key={o.id} className="border-b border-white/5">
                    <td className="py-2.5 font-mono text-[#D4A64A]">
                      {o.order_number}
                    </td>
                    <td className="py-2.5 text-white">{o.customer_name}</td>
                    <td className="py-2.5 text-[#E7DCCB]">{o.order_status}</td>
                    <td className="py-2.5 text-[#E7DCCB]/80 capitalize">
                      {o.payment_status.replace("_", "")}
                    </td>
                    <td className="py-2.5 text-right font-mono tabular-nums text-white">
                      {formatPKR(o.total_amount)}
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

export function MenuManagerSection({
  products,
  categories,
  onChanged,
  showToast,
}: {
  products: Product[];
  categories: Category[];
  onChanged: () => Promise<void>;
  showToast: (msg: string) => void;
}) {
  const [editing, setEditing] = useState<Partial<Product> | null>(null);
  const [variantsDraft, setVariantsDraft] = useState<
    { label: string; price: number }[]
  >([]);
  const [customizationsDraft, setCustomizationsDraft] = useState<
    ProductCustomizationOption[]
  >([]);
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);
  const [uploading, setUploading] = useState(false);

  const openNew = () => {
    setEditing({
      category_id: categories[0]?.id || 1,
      name: "",
      description: "",
      image_url: "",
      price: 1200,
      discount_price: null,
      preparation_time: 25,
      is_available: true,
      is_popular: false,
      is_featured: false,
      portion_type: "karahi",
      spice_level: "medium",
      is_vegetarian: false,
      serving_info: "",
      ingredients: "",
      allergens: "",
      track_inventory: false,
      stock_quantity: 25,
      low_stock_threshold: 5,
    });
    setVariantsDraft([
      { label: "Half (500g)", price: 1200 },
      { label: "Full (1kg)", price: 2200 },
    ]);
    setCustomizationsDraft([]);
  };

  const openEdit = (p: Product) => {
    setEditing({
      ...p,
      spice_level: p.spice_level || "medium",
      is_vegetarian: Boolean(p.is_vegetarian),
      serving_info: p.serving_info || "",
      ingredients: p.ingredients || "",
      allergens: p.allergens || "",
      track_inventory: Boolean(p.track_inventory),
      stock_quantity: p.stock_quantity ?? 25,
      low_stock_threshold: p.low_stock_threshold ?? 5,
    });
    setVariantsDraft(
      p.variants.length > 0
        ? p.variants.map((v) => ({ label: v.label, price: v.price }))
        : [{ label: "Standard", price: p.price }],
    );
    setCustomizationsDraft(
      (p.customizations || []).map((c) => ({
        id: c.id,
        name: c.name,
        price: c.price,
        group: c.group || "Add-ons",
      })),
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    const cleanedCustomizations = customizationsDraft
      .filter((c) => c.name.trim().length > 0)
      .map((c, idx) => ({
        id:
          c.id?.trim() ||
          `${c.name
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/(^-|-$)/g, "")}-${idx + 1}`,
        name: c.name.trim(),
        price: Math.max(0, Math.round(Number(c.price || 0))),
        group: c.group || "Add-ons",
      }));

    const payload = {
      ...editing,
      price: variantsDraft[0]?.price ?? editing.price ?? 0,
      variants: variantsDraft,
      customizations: cleanedCustomizations,
    };
    try {
      if (editing.id) {
        await apiFetch(`/api/admin/products/${editing.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        showToast("Dish updated and published to menu.");
      } else {
        await apiFetch("/api/admin/products", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        showToast("New dish published to live menu.");
      }
      setEditing(null);
      await onChanged();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Unable to save dish.");
    }
  };

  const handleToggleAvailable = async (p: Product) => {
    try {
      await apiFetch(`/api/admin/products/${p.id}`, {
        method: "PATCH",
        body: JSON.stringify({ is_available: !p.is_available }),
      });
      showToast(
        `${p.name} marked ${!p.is_available ? "Available" : "Unavailable"}.`,
      );
      await onChanged();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Unable to update availability.",
      );
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await apiFetch(`/api/admin/products/${deleteTarget.id}`, {
        method: "DELETE",
      });
      setDeleteTarget(null);
      showToast("Dish removed from menu.");
      await onChanged();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Unable to delete dish.");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-2xl font-bold text-white">
          Manage Menu ({products.length})
        </h2>
        <button
          type="button"
          onClick={openNew}
          className="px-4 py-2.5 rounded-lg bg-[#B5121B] hover:bg-[#710D16] text-white text-xs font-semibold inline-flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" /> Add New Dish
        </button>
      </div>

      {editing && (
        <form
          onSubmit={handleSave}
          className="p-6 rounded-xl bg-[#171717] border border-[#D4A64A]/40 space-y-4"
        >
          <h3 className="font-display text-lg font-semibold text-white">
            {editing.id ? `Edit: ${editing.name}` : "Create New Menu Item"}
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-[#E7DCCB] mb-1">
                Dish Name *
              </label>
              <input
                type="text"
                required
                value={editing.name || ""}
                onChange={(e) =>
                  setEditing({ ...editing, name: e.target.value })
                }
                className="w-full px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-[#E7DCCB] mb-1">
                Category *
              </label>
              <select
                value={editing.category_id || ""}
                onChange={(e) =>
                  setEditing({
                    ...editing,
                    category_id: Number(e.target.value),
                  })
                }
                className="w-full px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 text-sm text-white"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs text-[#E7DCCB] mb-1">
              Description *
            </label>
            <textarea
              rows={2}
              required
              value={editing.description || ""}
              onChange={(e) =>
                setEditing({ ...editing, description: e.target.value })
              }
              className="w-full px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 text-sm text-white"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-center">
            <div className="md:col-span-2 space-y-3">
              <div>
                <label className="block text-xs text-[#E7DCCB] mb-1">
                  Product Image URL
                </label>
                <input
                  type="text"
                  value={editing.image_url || ""}
                  onChange={(e) =>
                    setEditing({ ...editing, image_url: e.target.value })
                  }
                  placeholder="Upload a dish photo or paste an image URL"
                  className="w-full px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 text-sm text-white"
                />
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0B0B0B] border border-white/15 hover:border-[#D4A64A] text-xs font-semibold text-[#D4A64A] cursor-pointer">
                  <Upload className="w-4 h-4" />
                  {uploading ? "Uploading..." : "Upload Dish Photo"}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      setUploading(true);
                      try {
                        const url = await uploadAdminImage(f);
                        setEditing({ ...editing, image_url: url });
                        showToast("Image uploaded");
                      } catch (err) {
                        showToast(
                          err instanceof Error ? err.message : "Upload failed",
                        );
                      } finally {
                        setUploading(false);
                      }
                    }}
                  />
                </label>
                {editing.image_url && (
                  <button
                    type="button"
                    onClick={() => setEditing({ ...editing, image_url: "" })}
                    className="text-xs text-[#E7DCCB]/60 hover:text-white underline"
                  >
                    Clear Image
                  </button>
                )}
              </div>
            </div>
            <div>
              <span className="block text-xs text-[#E7DCCB]/70 mb-1.5">
                Live Image Preview
              </span>
              <div className="aspect-[4/3] rounded-xl overflow-hidden border border-white/15 bg-[#0B0B0B]">
                <DishImage
                  src={editing.image_url || ""}
                  alt={editing.name || "New Dish Preview"}
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-[#D4A64A]">
                Portion Sizes & PKR Prices
              </label>
              <button
                type="button"
                onClick={() =>
                  setVariantsDraft([...variantsDraft, { label: "", price: 0 }])
                }
                className="text-xs text-[#D4A64A] hover:underline"
              >
                + Add Portion
              </button>
            </div>
            {variantsDraft.map((v, idx) => (
              <div key={idx} className="grid grid-cols-5 gap-2">
                <input
                  type="text"
                  required
                  placeholder="Portion label (e.g. Half)"
                  value={v.label}
                  onChange={(e) => {
                    const next = [...variantsDraft];
                    next[idx].label = e.target.value;
                    setVariantsDraft(next);
                  }}
                  className="col-span-3 px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 text-xs text-white"
                />
                <input
                  type="number"
                  required
                  min={0}
                  placeholder="PKR Price"
                  value={v.price}
                  onChange={(e) => {
                    const next = [...variantsDraft];
                    next[idx].price = Number(e.target.value);
                    setVariantsDraft(next);
                  }}
                  className="col-span-1 px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 text-xs font-mono text-white"
                />
                <button
                  type="button"
                  disabled={variantsDraft.length <= 1}
                  onClick={() =>
                    setVariantsDraft(variantsDraft.filter((_, i) => i !== idx))
                  }
                  className="px-2 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 text-xs text-[#E7DCCB]/60 hover:text-[#B5121B]"
                >
                  Remove
                </button>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-[#E7DCCB] mb-1">
                Discount Price (PKR, Optional)
              </label>
              <input
                type="number"
                min={0}
                value={editing.discount_price ?? ""}
                onChange={(e) =>
                  setEditing({
                    ...editing,
                    discount_price: e.target.value
                      ? Number(e.target.value)
                      : null,
                  })
                }
                placeholder="Leave blank for regular price"
                className="w-full px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 text-sm font-mono text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-[#E7DCCB] mb-1">
                Preparation Time (Minutes)
              </label>
              <input
                type="number"
                min={5}
                value={editing.preparation_time ?? 25}
                onChange={(e) =>
                  setEditing({
                    ...editing,
                    preparation_time: Number(e.target.value) || 25,
                  })
                }
                className="w-full px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 text-sm font-mono text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs text-[#E7DCCB] mb-1">
                Default Spice Level
              </label>
              <select
                value={editing.spice_level || "medium"}
                onChange={(e) =>
                  setEditing({
                    ...editing,
                    spice_level: e.target.value as SpiceLevel,
                  })
                }
                className="w-full px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 text-sm text-white"
              >
                <option value="none">Not Spicy (Beverage / Dessert / Bread)</option>
                <option value="mild">Mild</option>
                <option value="medium">Medium (Signature)</option>
                <option value="spicy">Spicy</option>
                <option value="extra_spicy">Extra Spicy (Lahori)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-[#E7DCCB] mb-1">
                Serving Info (Optional)
              </label>
              <input
                type="text"
                value={editing.serving_info || ""}
                onChange={(e) =>
                  setEditing({ ...editing, serving_info: e.target.value })
                }
                placeholder="e.g. Serves 2–3 guests"
                className="w-full px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 text-sm text-white"
              />
            </div>
            <div className="flex items-end pb-2">
              <label className="inline-flex items-center gap-2 text-xs text-[#E7DCCB]">
                <input
                  type="checkbox"
                  checked={Boolean(editing.is_vegetarian)}
                  onChange={(e) =>
                    setEditing({ ...editing, is_vegetarian: e.target.checked })
                  }
                />
                Vegetarian Dish
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-[#E7DCCB] mb-1">
                Key Ingredients (Optional)
              </label>
              <input
                type="text"
                value={editing.ingredients || ""}
                onChange={(e) =>
                  setEditing({ ...editing, ingredients: e.target.value })
                }
                placeholder="e.g. Desii ghee, vine tomatoes, green chillies, ginger"
                className="w-full px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-[#E7DCCB] mb-1">
                Allergen Notes (Optional)
              </label>
              <input
                type="text"
                value={editing.allergens || ""}
                onChange={(e) =>
                  setEditing({ ...editing, allergens: e.target.value })
                }
                placeholder="e.g. Dairy, Tree Nuts (Almonds), Sesame"
                className="w-full px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 text-sm text-white"
              />
            </div>
          </div>

          {/* Paid Customizations / Add-ons Builder */}
          <div className="p-4 rounded-xl bg-[#0B0B0B] border border-white/10 space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-[#D4A64A]">
                Customizations & Add-ons ({customizationsDraft.length})
              </label>
              <button
                type="button"
                onClick={() =>
                  setCustomizationsDraft([
                    ...customizationsDraft,
                    { id: "", name: "", price: 150, group: "Add-ons" },
                  ])
                }
                className="text-xs text-[#D4A64A] hover:underline"
              >
                + Add Option
              </button>
            </div>
            {customizationsDraft.length === 0 ? (
              <p className="text-[11px] text-[#E7DCCB]/55">
                No paid add-ons configured for this dish (e.g., Extra Desii Ghee, Extra Cheese Naan, Mint Raita).
              </p>
            ) : (
              customizationsDraft.map((opt, idx) => (
                <div key={idx} className="grid grid-cols-5 gap-2">
                  <input
                    type="text"
                    required
                    placeholder="Add-on label (e.g. Extra Raita)"
                    value={opt.name}
                    onChange={(e) => {
                      const next = [...customizationsDraft];
                      next[idx] = { ...next[idx], name: e.target.value };
                      setCustomizationsDraft(next);
                    }}
                    className="col-span-3 px-3 py-2 rounded-lg bg-[#171717] border border-white/10 text-xs text-white"
                  />
                  <input
                    type="number"
                    min={0}
                    placeholder="PKR"
                    value={opt.price}
                    onChange={(e) => {
                      const next = [...customizationsDraft];
                      next[idx] = { ...next[idx], price: Number(e.target.value) };
                      setCustomizationsDraft(next);
                    }}
                    className="col-span-1 px-3 py-2 rounded-lg bg-[#171717] border border-white/10 text-xs font-mono text-white"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setCustomizationsDraft(
                        customizationsDraft.filter((_, i) => i !== idx),
                      )
                    }
                    className="px-2 py-2 rounded-lg bg-[#171717] border border-white/10 text-xs text-[#E7DCCB]/60 hover:text-[#B5121B]"
                  >
                    Remove
                  </button>
                </div>
              ))
            )}
          </div>

          {/* Inventory Tracking Controls */}
          <div className="p-4 rounded-xl bg-[#0B0B0B] border border-white/10 grid grid-cols-1 sm:grid-cols-3 gap-4 items-center">
            <label className="inline-flex items-center gap-2 text-xs text-[#E7DCCB]">
              <input
                type="checkbox"
                checked={Boolean(editing.track_inventory)}
                onChange={(e) =>
                  setEditing({ ...editing, track_inventory: e.target.checked })
                }
              />
              Track Daily Kitchen Stock
            </label>
            <div>
              <label className="block text-[11px] text-[#E7DCCB]/70 mb-1">
                Stock Quantity (Servings)
              </label>
              <input
                type="number"
                min={0}
                disabled={!editing.track_inventory}
                value={editing.stock_quantity ?? 25}
                onChange={(e) =>
                  setEditing({
                    ...editing,
                    stock_quantity: Math.max(0, Number(e.target.value)),
                  })
                }
                className="w-full px-3 py-1.5 rounded-lg bg-[#171717] border border-white/10 text-xs font-mono text-white disabled:opacity-40"
              />
            </div>
            <div>
              <label className="block text-[11px] text-[#E7DCCB]/70 mb-1">
                Low-Stock Alert Threshold
              </label>
              <input
                type="number"
                min={0}
                disabled={!editing.track_inventory}
                value={editing.low_stock_threshold ?? 5}
                onChange={(e) =>
                  setEditing({
                    ...editing,
                    low_stock_threshold: Math.max(0, Number(e.target.value)),
                  })
                }
                className="w-full px-3 py-1.5 rounded-lg bg-[#171717] border border-white/10 text-xs font-mono text-white disabled:opacity-40"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-6 text-xs text-[#E7DCCB]">
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={Boolean(editing.is_available)}
                onChange={(e) =>
                  setEditing({ ...editing, is_available: e.target.checked })
                }
              />
              Available for Ordering
            </label>
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={Boolean(editing.is_popular)}
                onChange={(e) =>
                  setEditing({ ...editing, is_popular: e.target.checked })
                }
              />
              Feature in Popular Dishes
            </label>
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={Boolean(editing.is_featured)}
                onChange={(e) =>
                  setEditing({ ...editing, is_featured: e.target.checked })
                }
              />
              Feature in Specialties
            </label>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="px-4 py-2 rounded-lg bg-[#0B0B0B] border border-white/15 text-xs text-[#E7DCCB]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-lg bg-[#B5121B] text-white text-xs font-semibold"
            >
              Save & Publish
            </button>
          </div>
        </form>
      )}

      <div className="overflow-x-auto rounded-xl bg-[#171717] border border-white/10">
        <table className="w-full text-xs">
          <thead>
            <tr className="text-left text-[#E7DCCB]/60 border-b border-white/10">
              <th className="p-3.5">Dish</th>
              <th className="p-3.5">Category</th>
              <th className="p-3.5">Prices (PKR)</th>
              <th className="p-3.5">Availability</th>
              <th className="p-3.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {products.map((p) => (
              <tr
                key={p.id}
                className="border-b border-white/5 hover:bg-white/[0.02]"
              >
                <td className="p-3.5">
                  <div className="flex items-center gap-3">
                    <DishImage
                      src={p.image_url}
                      alt={p.name}
                      className="w-11 h-11 rounded-lg object-cover shrink-0"
                    />
                    <div>
                      <div className="font-semibold text-white">{p.name}</div>
                      <div className="text-[11px] text-[#E7DCCB]/50">
                        {p.is_popular ? "Popular ·" : ""}
                        {p.is_featured ? "Specialty" : ""}
                      </div>
                    </div>
                  </div>
                </td>
                <td className="p-3.5 text-[#E7DCCB]/80">{p.category_name}</td>
                <td className="p-3.5 font-mono text-[#D4A64A] tabular-nums">
                  {p.variants.map((v) => `${v.label}: ${v.price}`).join(" |")}
                </td>
                <td className="p-3.5">
                  <button
                    type="button"
                    onClick={() => handleToggleAvailable(p)}
                    className={`px-2.5 py-1 rounded text-[11px] font-semibold ${
                      p.is_available
                        ? "bg-emerald-950/60 border border-emerald-600/40 text-emerald-300"
                        : "bg-[#710D16]/40 border border-[#B5121B] text-red-200"
                    }`}
                  >
                    {p.is_available ? "Available" : "Unavailable"}
                  </button>
                </td>
                <td className="p-3.5 text-right space-x-2 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => openEdit(p)}
                    className="px-2.5 py-1.5 rounded bg-[#0B0B0B] border border-white/15 text-[#E7DCCB] hover:border-[#D4A64A]"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(p)}
                    className="p-1.5 rounded bg-[#0B0B0B] border border-white/15 text-[#E7DCCB]/70 hover:text-[#B5121B]"
                  >
                    <Trash2 className="w-3.5 h-3.5 inline" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Menu Dish"
        message={`Are you sure you want to remove"${deleteTarget?.name}" from the menu?`}
        confirmLabel="Delete Dish"
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

export function OrdersManagerSection({
  orders,
  onRefresh,
  showToast,
}: {
  orders: Order[];
  onRefresh: () => Promise<void>;
  showToast: (msg: string) => void;
}) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [dateFilter, setDateFilter] = useState("");
  const [inspectOrder, setInspectOrder] = useState<Order | null>(null);
  const [confirmCancel, setConfirmCancel] = useState<Order | null>(null);

  const filtered = orders.filter((o) => {
    const q = search.trim().toLowerCase();
    const matchQ =
      !q ||
      o.order_number.toLowerCase().includes(q) ||
      o.customer_name.toLowerCase().includes(q) ||
      o.customer_phone.toLowerCase().includes(q);
    const matchStatus =
      statusFilter === "All" || o.order_status === statusFilter;
    const matchDate = !dateFilter || o.created_at.slice(0, 10) === dateFilter;
    return matchQ && matchStatus && matchDate;
  });

  const updateOrder = async (
    id: number,
    patch: { order_status?: OrderStatus; payment_status?: PaymentStatus },
  ) => {
    try {
      await apiFetch(`/api/admin/orders/${id}`, {
        method: "PATCH",
        body: JSON.stringify(patch),
      });
      showToast("Order updated.");
      await onRefresh();
      if (inspectOrder?.id === id) {
        setInspectOrder((prev) => (prev ? { ...prev, ...patch } : null));
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Unable to update order.");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-2xl font-bold text-white">
          Manage Orders
        </h2>
        <div className="flex flex-wrap gap-2">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search order #, name, phone..."
            className="px-3 py-2 rounded-lg bg-[#171717] border border-white/10 text-xs text-white"
          />
          <input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="px-3 py-2 rounded-lg bg-[#171717] border border-white/10 text-xs text-white"
          />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 rounded-lg bg-[#171717] border border-white/10 text-xs text-white"
          >
            {[
              "All",
              "Pending",
              "Confirmed",
              "Preparing",
              "Ready",
              "Out for Delivery",
              "Delivered",
              "Cancelled",
            ].map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl bg-[#171717] border border-white/10">
        <table className="w-full text-xs">
          <thead>
            <tr className="text-left text-[#E7DCCB]/60 border-b border-white/10">
              <th className="p-3.5">Order #</th>
              <th className="p-3.5">Customer</th>
              <th className="p-3.5">Type</th>
              <th className="p-3.5">Order Status</th>
              <th className="p-3.5">Payment</th>
              <th className="p-3.5 text-right">Total</th>
              <th className="p-3.5 text-right">Manage</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((o) => (
              <tr
                key={o.id}
                className="border-b border-white/5 hover:bg-white/[0.02]"
              >
                <td className="p-3.5 font-mono text-[#D4A64A]">
                  {o.order_number}
                </td>
                <td className="p-3.5">
                  <div className="text-white font-medium">
                    {o.customer_name}
                  </div>
                  <div className="text-[11px] text-[#E7DCCB]/60 font-mono">
                    {o.customer_phone}
                  </div>
                </td>
                <td className="p-3.5 capitalize text-[#E7DCCB]">
                  {o.order_type.replace("_", "")}
                </td>
                <td className="p-3.5">
                  <select
                    value={o.order_status}
                    onChange={(e) => {
                      const next = e.target.value as OrderStatus;
                      if (next === "Cancelled") setConfirmCancel(o);
                      else updateOrder(o.id, { order_status: next });
                    }}
                    className="px-2.5 py-1.5 rounded bg-[#0B0B0B] border border-white/15 text-xs text-white"
                  >
                    {[
                      "Pending",
                      "Confirmed",
                      "Preparing",
                      "Ready",
                      "Out for Delivery",
                      "Delivered",
                      "Cancelled",
                    ].map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="p-3.5">
                  <select
                    value={o.payment_status}
                    onChange={(e) =>
                      updateOrder(o.id, {
                        payment_status: e.target.value as PaymentStatus,
                      })
                    }
                    className="px-2.5 py-1.5 rounded bg-[#0B0B0B] border border-white/15 text-xs text-[#D4A64A]"
                  >
                    {[
                      "Pending",
                      "Awaiting Verification",
                      "Paid",
                      "Failed",
                      "Refunded",
                    ].map((ps) => (
                      <option key={ps} value={ps}>
                        {ps}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="p-3.5 text-right font-mono tabular-nums text-white font-semibold">
                  {formatPKR(o.total_amount)}
                </td>
                <td className="p-3.5 text-right">
                  <button
                    type="button"
                    onClick={() => setInspectOrder(o)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#0B0B0B] border border-white/15 text-[#E7DCCB] hover:border-[#D4A64A]"
                  >
                    <Eye className="w-3.5 h-3.5" /> Receipt
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {inspectOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/80 no-print"
            onClick={() => setInspectOrder(null)}
          />
          <div className="relative z-10 w-full max-w-lg max-h-[90vh] overflow-y-auto bg-[#171717] text-white border border-white/15 rounded-2xl p-6 space-y-4 print:max-h-none print:overflow-visible print:bg-white print:text-black">
            <div className="flex items-start justify-between border-b border-white/10 pb-3">
              <div>
                <h3 className="font-display text-xl font-bold text-white print:text-black">
                  LAZAT RESTAURANT — Order Receipt
                </h3>
                <p className="font-mono text-xs text-[#D4A64A] print:text-black">
                  {inspectOrder.order_number} · {inspectOrder.created_at}
                </p>
              </div>
              <button
                type="button"
                onClick={() => window.print()}
                className="no-print inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#D4A64A] text-[#0B0B0B] text-xs font-semibold"
              >
                <Printer className="w-3.5 h-3.5" /> Print Receipt
              </button>
            </div>

            <div className="text-xs space-y-1 text-[#E7DCCB] print:text-black">
              <p>
                <strong className="text-white print:text-black">
                  Customer:
                </strong>
                {""}
                {inspectOrder.customer_name} ({inspectOrder.customer_phone})
              </p>
              <p>
                <strong className="text-white print:text-black">
                  Service:
                </strong>
                {""}
                {inspectOrder.order_type.toUpperCase()} —{""}
                {inspectOrder.delivery_address || "Restaurant Counter"} (
                {inspectOrder.city})
              </p>
              {inspectOrder.special_instructions && (
                <p>
                  <strong className="text-white print:text-black">
                    Notes:
                  </strong>
                  {""}
                  {inspectOrder.special_instructions}
                </p>
              )}
              <p>
                <strong className="text-white print:text-black">
                  Payment:
                </strong>
                {""}
                {inspectOrder.payment_method.toUpperCase()} (
                {inspectOrder.payment_status})
              </p>
            </div>

            <div className="border-t border-b border-white/10 py-3 space-y-2.5 text-xs">
              {(inspectOrder.items || []).map((it) => (
                <div
                  key={it.id}
                  className="flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <DishImage
                      src={it.image_url}
                      alt={it.product_name}
                      className="no-print w-10 h-10 rounded-lg object-cover shrink-0 border border-white/10"
                    />
                    <div className="min-w-0">
                      <span className="block truncate">
                        {it.quantity} × {it.product_name} ({it.selected_variant}
                        )
                      </span>
                      {it.special_instructions && (
                        <div className="text-[11px] opacity-75 italic">
                          {it.special_instructions}
                        </div>
                      )}
                    </div>
                  </div>
                  <span className="font-mono tabular-nums shrink-0">
                    {formatPKR(it.total_price)}
                  </span>
                </div>
              ))}
            </div>

            <div className="space-y-1 text-xs">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span className="font-mono">
                  {formatPKR(inspectOrder.subtotal)}
                </span>
              </div>
              {inspectOrder.discount_amount > 0 && (
                <div className="flex justify-between">
                  <span>Discount ({inspectOrder.coupon_code})</span>
                  <span className="font-mono">
                    -{formatPKR(inspectOrder.discount_amount)}
                  </span>
                </div>
              )}
              <div className="flex justify-between">
                <span>Delivery</span>
                <span className="font-mono">
                  {formatPKR(inspectOrder.delivery_fee)}
                </span>
              </div>
              <div className="flex justify-between text-sm font-bold pt-1">
                <span>Grand Total</span>
                <span className="font-mono">
                  {formatPKR(inspectOrder.total_amount)}
                </span>
              </div>
            </div>

            <div className="no-print flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setInspectOrder(null)}
                className="px-4 py-2 rounded-lg bg-[#0B0B0B] border border-white/15 text-xs text-white"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmCancel)}
        title="Cancel Order"
        message={`Cancel order ${confirmCancel?.order_number}?`}
        confirmLabel="Cancel Order"
        onConfirm={async () => {
          if (confirmCancel)
            await updateOrder(confirmCancel.id, { order_status: "Cancelled" });
          setConfirmCancel(null);
        }}
        onCancel={() => setConfirmCancel(null)}
      />
    </div>
  );
}

export function SettingsFormsSection({
  mode,
  settings,
  onSaved,
  showToast,
}: {
  mode: "delivery" | "payment" | "restaurant";
  settings: RestaurantSettings;
  onSaved: () => Promise<void>;
  showToast: (msg: string) => void;
}) {
  const [form, setForm] = useState<RestaurantSettings>({ ...settings });
  const [saving, setSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch("/api/admin/settings", {
        method: "PATCH",
        body: JSON.stringify(form),
      });
      await onSaved();
      showToast("Settings saved and applied live.");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Unable to save settings.",
      );
    } finally {
      setSaving(false);
    }
  };

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [updatingPassword, setUpdatingPassword] = useState(false);

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setUpdatingPassword(true);
    try {
      await apiFetch("/api/auth/change-password", {
        method: "POST",
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword("");
      setNewPassword("");
      showToast("Administrator password updated successfully.");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Unable to update password.",
      );
    } finally {
      setUpdatingPassword(false);
    }
  };

  return (
    <div className="space-y-6 max-w-2xl">
      <form
        onSubmit={handleSave}
        className="p-6 rounded-xl bg-[#171717] border border-white/10 space-y-5"
      >
        <h2 className="font-display text-2xl font-bold text-white capitalize">
          {mode} Settings
        </h2>

        {mode === "delivery" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-[#E7DCCB] mb-1">
                Delivery Fee (PKR)
              </label>
              <input
                type="number"
                value={form.delivery_fee}
                onChange={(e) =>
                  setForm({ ...form, delivery_fee: Number(e.target.value) })
                }
                className="w-full px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 text-sm font-mono text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-[#E7DCCB] mb-1">
                Free Delivery Threshold (PKR)
              </label>
              <input
                type="number"
                value={form.free_delivery_threshold}
                onChange={(e) =>
                  setForm({
                    ...form,
                    free_delivery_threshold: Number(e.target.value),
                  })
                }
                className="w-full px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 text-sm font-mono text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-[#E7DCCB] mb-1">
                Minimum Order Amount (PKR)
              </label>
              <input
                type="number"
                value={form.min_order_amount}
                onChange={(e) =>
                  setForm({ ...form, min_order_amount: Number(e.target.value) })
                }
                className="w-full px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 text-sm font-mono text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-[#E7DCCB] mb-1">
                Prep Time (Minutes)
              </label>
              <input
                type="number"
                value={form.prep_time_minutes}
                onChange={(e) =>
                  setForm({ ...form, prep_time_minutes: Number(e.target.value) })
                }
                className="w-full px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 text-sm font-mono text-white"
              />
            </div>
            <label className="sm:col-span-2 inline-flex items-center gap-2 text-xs text-[#E7DCCB]">
              <input
                type="checkbox"
                checked={form.dine_in_enabled}
                onChange={(e) =>
                  setForm({ ...form, dine_in_enabled: e.target.checked })
                }
              />
              Enable Dine-In Ordering at Checkout
            </label>
          </div>
        )}

        {mode === "payment" && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-white">
              <label className="p-3 rounded-lg bg-[#0B0B0B] border border-white/10 flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={form.jazzcash_enabled}
                  onChange={(e) =>
                    setForm({ ...form, jazzcash_enabled: e.target.checked })
                  }
                />
                Enable JazzCash Checkout
              </label>
              <label className="p-3 rounded-lg bg-[#0B0B0B] border border-white/10 flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={form.easypaisa_enabled}
                  onChange={(e) =>
                    setForm({ ...form, easypaisa_enabled: e.target.checked })
                  }
                />
                Enable EasyPaisa Checkout
              </label>
              <label className="p-3 rounded-lg bg-[#0B0B0B] border border-white/10 flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={form.bank_transfer_enabled}
                  onChange={(e) =>
                    setForm({ ...form, bank_transfer_enabled: e.target.checked })
                  }
                />
                Enable Bank Transfer (IBAN)
              </label>
              <label className="p-3 rounded-lg bg-[#0B0B0B] border border-white/10 flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={form.card_enabled}
                  onChange={(e) =>
                    setForm({ ...form, card_enabled: e.target.checked })
                  }
                />
                Enable Visa / Mastercard (PayFast PK)
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-[#E7DCCB] mb-1">
                  Bank Name
                </label>
                <input
                  type="text"
                  value={form.bank_name}
                  onChange={(e) =>
                    setForm({ ...form, bank_name: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-[#E7DCCB] mb-1">
                  Account Title
                </label>
                <input
                  type="text"
                  value={form.bank_account_title}
                  onChange={(e) =>
                    setForm({ ...form, bank_account_title: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 text-sm text-white"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs text-[#E7DCCB] mb-1">
                  Bank IBAN
                </label>
                <input
                  type="text"
                  value={form.bank_iban}
                  onChange={(e) =>
                    setForm({ ...form, bank_iban: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 text-sm font-mono text-white"
                />
              </div>
            </div>

            {settings.gateways && (
              <div className="p-4 rounded-xl bg-[#0B0B0B] border border-white/10 space-y-2">
                <p className="text-xs font-semibold text-[#D4A64A]">
                  Server Gateway Environment Status
                </p>
                {settings.gateways.map((g) => (
                  <div
                    key={g.provider}
                    className="text-xs flex justify-between gap-2 text-[#E7DCCB]/80"
                  >
                    <span>{g.label}</span>
                    <span className="font-mono text-[#D4A64A] uppercase">
                      {g.mode}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {mode === "restaurant" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-[#E7DCCB] mb-1">
                Restaurant Name
              </label>
              <input
                type="text"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-[#E7DCCB] mb-1">
                Brand Tagline
              </label>
              <input
                type="text"
                value={form.tagline}
                onChange={(e) => setForm({ ...form, tagline: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 text-sm text-white"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs text-[#E7DCCB] mb-1">Address</label>
              <input
                type="text"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-[#E7DCCB] mb-1">
                Phone Number
              </label>
              <input
                type="text"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-[#E7DCCB] mb-1">
                WhatsApp Number
              </label>
              <input
                type="text"
                value={form.whatsapp}
                onChange={(e) => setForm({ ...form, whatsapp: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-[#E7DCCB] mb-1">
                Opening Hours
              </label>
              <input
                type="text"
                value={form.opening_hours}
                onChange={(e) =>
                  setForm({ ...form, opening_hours: e.target.value })
                }
                className="w-full px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-[#E7DCCB] mb-1">
                Logo URL (or upload)
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={form.logo_url}
                  onChange={(e) => setForm({ ...form, logo_url: e.target.value })}
                  className="flex-1 px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 text-sm text-white"
                />
                <label className="px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/15 text-xs text-[#D4A64A] cursor-pointer">
                  {uploadingLogo ? "Uploading..." : "Upload"}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      setUploadingLogo(true);
                      try {
                        const url = await uploadAdminImage(f);
                        setForm({ ...form, logo_url: url });
                        showToast("Logo uploaded");
                      } catch (err) {
                        showToast(
                          err instanceof Error
                            ? err.message
                            : "Logo upload failed",
                        );
                      } finally {
                        setUploadingLogo(false);
                      }
                    }}
                  />
                </label>
              </div>
            </div>
            <div>
              <label className="block text-xs text-[#E7DCCB] mb-1">
                Instagram URL
              </label>
              <input
                type="text"
                value={form.instagram_url}
                onChange={(e) =>
                  setForm({ ...form, instagram_url: e.target.value })
                }
                className="w-full px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-[#E7DCCB] mb-1">
                Facebook URL
              </label>
              <input
                type="text"
                value={form.facebook_url}
                onChange={(e) =>
                  setForm({ ...form, facebook_url: e.target.value })
                }
                className="w-full px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 text-sm text-white"
              />
            </div>
          </div>
        )}

        <button
          type="submit"
          disabled={saving}
          className="px-6 py-2.5 rounded-lg bg-[#B5121B] hover:bg-[#710D16] text-white text-xs font-semibold"
        >
          {saving ? "Saving..." : "Save Changes"}
        </button>
      </form>

      {mode === "restaurant" && (
        <form
          onSubmit={handlePasswordChange}
          className="p-6 rounded-xl bg-[#171717] border border-white/10 space-y-4"
        >
          <div>
            <h3 className="font-display text-xl font-bold text-white">
              Administrator Password & Security
            </h3>
            <p className="text-xs text-[#E7DCCB]/70 mt-1">
              Update your active administrator password. Note: if{" "}
              <span className="font-mono text-[#D4A64A]">ADMIN_PASSWORD</span> is
              set in server environment secrets, update it there as well so it stays
              synced across restarts.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-[#E7DCCB] mb-1">
                Current Password
              </label>
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-[#E7DCCB] mb-1">
                New Password (min 8 chars)
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 text-sm text-white"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={updatingPassword}
            className="px-5 py-2.5 rounded-lg bg-[#0B0B0B] border border-[#D4A64A]/40 hover:border-[#D4A64A] text-[#D4A64A] text-xs font-semibold"
          >
            {updatingPassword ? "Updating..." : "Update Administrator Password"}
          </button>
        </form>
      )}
    </div>
  );
}

interface InventoryItemRow {
  id: number;
  name: string;
  price: number;
  image_url: string;
  is_available: boolean;
  category_name: string;
  track_inventory: boolean;
  stock_quantity: number;
  low_stock_threshold: number;
  is_low_stock: boolean;
  is_out_of_stock: boolean;
}

interface InventoryPayload {
  items: InventoryItemRow[];
  lowStockCount: number;
  outOfStockCount: number;
  transactions: InventoryTransaction[];
}

export function InventoryManagerSection({
  onChanged,
  showToast,
}: {
  onChanged: () => Promise<void>;
  showToast: (msg: string) => void;
}) {
  const [data, setData] = useState<InventoryPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "tracked" | "low" | "out">("all");
  const [adjusting, setAdjusting] = useState<InventoryItemRow | null>(null);
  const [mode, setMode] = useState<"restock" | "deduct" | "set">("restock");
  const [qty, setQty] = useState(10);
  const [thresholdInput, setThresholdInput] = useState(5);
  const [trackToggle, setTrackToggle] = useState(true);
  const [reason, setReason] = useState("Daily Kitchen Prep Restock");
  const [saving, setSaving] = useState(false);

  const loadInventory = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<InventoryPayload>("/api/admin/inventory");
      setData(res);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to load inventory.");
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadInventory();
  }, [loadInventory]);

  const handleQuickAdjust = async (
    row: InventoryItemRow,
    quickMode: "restock" | "set",
    quickQty: number,
    quickTrack = true,
  ) => {
    try {
      await apiFetch("/api/admin/inventory/adjust", {
        method: "POST",
        body: JSON.stringify({
          product_id: row.id,
          mode: quickMode,
          quantity: quickQty,
          track_inventory: quickTrack,
          reason:
            quickMode === "restock"
              ? `Quick restock +${quickQty}`
              : "Toggled kitchen stock tracking",
        }),
      });
      showToast(`${row.name} inventory updated.`);
      await Promise.all([loadInventory(), onChanged()]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Unable to update stock.");
    }
  };

  const handleAdjustSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjusting) return;
    setSaving(true);
    try {
      await apiFetch("/api/admin/inventory/adjust", {
        method: "POST",
        body: JSON.stringify({
          product_id: adjusting.id,
          mode,
          quantity: qty,
          track_inventory: trackToggle,
          low_stock_threshold: thresholdInput,
          reason,
        }),
      });
      setAdjusting(null);
      showToast(`Saved inventory for ${adjusting.name}.`);
      await Promise.all([loadInventory(), onChanged()]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Unable to adjust stock.");
    } finally {
      setSaving(false);
    }
  };

  const rows = (data?.items || []).filter((it) => {
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      it.name.toLowerCase().includes(q) ||
      it.category_name.toLowerCase().includes(q);
    if (!matchesSearch) return false;
    if (filter === "tracked") return it.track_inventory;
    if (filter === "low") return it.is_low_stock;
    if (filter === "out") return it.is_out_of_stock;
    return true;
  });

  const trackedCount = (data?.items || []).filter((i) => i.track_inventory).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold text-white flex items-center gap-2">
            <Boxes className="w-6 h-6 text-[#D4A64A]" /> Inventory & Kitchen Stock Control
          </h2>
          <p className="text-xs text-[#E7DCCB]/65 mt-1">
            Monitor servings remaining per dish. When tracked stock reaches zero, dishes automatically mark as Out of Stock on the storefront.
          </p>
        </div>
        <button
          type="button"
          onClick={loadInventory}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#171717] border border-white/15 hover:border-[#D4A64A] text-xs font-semibold text-[#D4A64A]"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh Stock
        </button>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-xl bg-[#171717] border border-white/10">
          <span className="text-xs text-[#E7DCCB]/65">Total Dishes</span>
          <div className="font-mono text-2xl font-bold text-white mt-1 tabular-nums">
            {data?.items.length ?? 0}
          </div>
        </div>
        <div className="p-4 rounded-xl bg-[#171717] border border-white/10">
          <span className="text-xs text-[#E7DCCB]/65">Stock-Tracked Dishes</span>
          <div className="font-mono text-2xl font-bold text-[#D4A64A] mt-1 tabular-nums">
            {trackedCount}
          </div>
        </div>
        <div className="p-4 rounded-xl bg-[#171717] border border-amber-500/30">
          <span className="text-xs text-amber-300 flex items-center gap-1">
            <AlertTriangle className="w-3.5 h-3.5" /> Low Stock Alerts
          </span>
          <div className="font-mono text-2xl font-bold text-amber-300 mt-1 tabular-nums">
            {data?.lowStockCount ?? 0}
          </div>
        </div>
        <div className="p-4 rounded-xl bg-[#171717] border border-[#B5121B]/40">
          <span className="text-xs text-red-300">Out of Stock / Hidden</span>
          <div className="font-mono text-2xl font-bold text-red-300 mt-1 tabular-nums">
            {data?.outOfStockCount ?? 0}
          </div>
        </div>
      </div>

      {/* Adjust Stock Drawer / Form */}
      {adjusting && (
        <form
          onSubmit={handleAdjustSubmit}
          className="p-5 rounded-xl bg-[#171717] border border-[#D4A64A]/40 space-y-4 text-xs"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-display text-lg font-semibold text-white">
              Adjust Stock — {adjusting.name}
            </h3>
            <span className="font-mono text-[#D4A64A]">
              Current Stock: {adjusting.stock_quantity}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-[#E7DCCB] mb-1">Action</label>
              <select
                value={mode}
                onChange={(e) => setMode(e.target.value as typeof mode)}
                className="w-full px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 text-white"
              >
                <option value="restock">Restock (+ Add)</option>
                <option value="deduct">Deduct (- Subtract)</option>
                <option value="set">Set Exact Count (=)</option>
              </select>
            </div>
            <div>
              <label className="block text-[#E7DCCB] mb-1">Quantity</label>
              <input
                type="number"
                min={0}
                required
                value={qty}
                onChange={(e) => setQty(Math.max(0, Number(e.target.value)))}
                className="w-full px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 font-mono text-white"
              />
            </div>
            <div>
              <label className="block text-[#E7DCCB] mb-1">Low-Stock Threshold</label>
              <input
                type="number"
                min={0}
                value={thresholdInput}
                onChange={(e) => setThresholdInput(Math.max(0, Number(e.target.value)))}
                className="w-full px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 font-mono text-white"
              />
            </div>
            <div className="flex items-end pb-2">
              <label className="inline-flex items-center gap-2 text-[#E7DCCB]">
                <input
                  type="checkbox"
                  checked={trackToggle}
                  onChange={(e) => setTrackToggle(e.target.checked)}
                />
                Enforce Stock Cap
              </label>
            </div>
          </div>

          <div>
            <label className="block text-[#E7DCCB] mb-1">Audit Reason</label>
            <input
              type="text"
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Morning meat & spice prep delivery"
              className="w-full px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 text-white"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setAdjusting(null)}
              className="px-4 py-2 rounded-lg bg-[#0B0B0B] border border-white/15 text-[#E7DCCB]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-lg bg-[#B5121B] hover:bg-[#710D16] text-white font-semibold"
            >
              {saving ? "Saving..." : "Apply Stock Update"}
            </button>
          </div>
        </form>
      )}

      {/* Search & Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2 text-xs">
          {[
            { id: "all", label: "All Dishes" },
            { id: "tracked", label: "Tracked Only" },
            { id: "low", label: `Low Stock (${data?.lowStockCount ?? 0})` },
            { id: "out", label: `Out of Stock (${data?.outOfStockCount ?? 0})` },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id as typeof filter)}
              className={`px-3 py-1.5 rounded-lg font-medium border ${
                filter === f.id
                  ? "bg-[#B5121B] border-[#B5121B] text-white"
                  : "bg-[#171717] border-white/10 text-[#E7DCCB]/80 hover:border-[#D4A64A]"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search dish or category..."
          className="px-3 py-2 rounded-lg bg-[#171717] border border-white/10 text-xs text-white w-60"
        />
      </div>

      {/* Inventory Table */}
      <div className="overflow-x-auto rounded-xl bg-[#171717] border border-white/10">
        <table className="w-full text-xs">
          <thead>
            <tr className="text-left text-[#E7DCCB]/60 border-b border-white/10">
              <th className="p-3.5">Dish</th>
              <th className="p-3.5">Tracking</th>
              <th className="p-3.5">Remaining</th>
              <th className="p-3.5">Threshold</th>
              <th className="p-3.5">Status</th>
              <th className="p-3.5 text-right">Quick Actions</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((it) => (
              <tr
                key={it.id}
                className="border-b border-white/5 hover:bg-white/[0.02]"
              >
                <td className="p-3.5">
                  <div className="flex items-center gap-3">
                    <DishImage
                      src={it.image_url}
                      alt={it.name}
                      className="w-10 h-10 rounded-lg object-cover shrink-0"
                    />
                    <div>
                      <div className="font-semibold text-white">{it.name}</div>
                      <div className="text-[11px] text-[#E7DCCB]/55">
                        {it.category_name} · {formatPKR(it.price)}
                      </div>
                    </div>
                  </div>
                </td>
                <td className="p-3.5">
                  <button
                    type="button"
                    onClick={() =>
                      handleQuickAdjust(
                        it,
                        "set",
                        it.stock_quantity,
                        !it.track_inventory,
                      )
                    }
                    className={`px-2.5 py-1 rounded text-[11px] font-semibold border ${
                      it.track_inventory
                        ? "bg-[#D4A64A]/15 border-[#D4A64A]/40 text-[#D4A64A]"
                        : "bg-[#0B0B0B] border-white/15 text-[#E7DCCB]/60"
                    }`}
                  >
                    {it.track_inventory ? "Tracked" : "Unlimited"}
                  </button>
                </td>
                <td className="p-3.5 font-mono tabular-nums text-white font-semibold">
                  {it.track_inventory ? it.stock_quantity : "∞"}
                </td>
                <td className="p-3.5 font-mono tabular-nums text-[#E7DCCB]/70">
                  {it.track_inventory ? it.low_stock_threshold : "—"}
                </td>
                <td className="p-3.5">
                  {it.is_out_of_stock ? (
                    <span className="px-2 py-0.5 rounded bg-[#710D16]/40 border border-[#B5121B] text-red-200 text-[11px] font-semibold">
                      Out of Stock
                    </span>
                  ) : it.is_low_stock ? (
                    <span className="px-2 py-0.5 rounded bg-amber-950/60 border border-amber-500/40 text-amber-300 text-[11px] font-semibold">
                      Low Stock
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-950/60 border border-emerald-600/40 text-emerald-300 text-[11px] font-semibold">
                      <CheckCircle2 className="w-3 h-3" /> In Stock
                    </span>
                  )}
                </td>
                <td className="p-3.5 text-right space-x-2 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => handleQuickAdjust(it, "restock", 10, true)}
                    className="px-2.5 py-1.5 rounded bg-[#0B0B0B] border border-white/15 hover:border-[#D4A64A] text-[#D4A64A] font-mono"
                  >
                    +10
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAdjusting(it);
                      setMode("restock");
                      setQty(15);
                      setThresholdInput(it.low_stock_threshold);
                      setTrackToggle(it.track_inventory);
                      setReason("Kitchen restock adjustment");
                    }}
                    className="px-2.5 py-1.5 rounded bg-[#0B0B0B] border border-white/15 hover:border-[#D4A64A] text-[#E7DCCB]"
                  >
                    Adjust
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Audit Log */}
      <div className="p-5 rounded-xl bg-[#171717] border border-white/10 space-y-3">
        <h3 className="font-display text-lg font-semibold text-white">
          Recent Stock Movements & Order Deductions
        </h3>
        {!data || data.transactions.length === 0 ? (
          <p className="text-xs text-[#E7DCCB]/60">
            No stock adjustments or tracked order deductions logged yet.
          </p>
        ) : (
          <div className="divide-y divide-white/10 max-h-80 overflow-y-auto pr-1">
            {data.transactions.map((tx) => (
              <div
                key={tx.id}
                className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div>
                  <span className="font-semibold text-white">{tx.product_name}</span>{" "}
                  <span className="text-[#E7DCCB]/70">· {tx.reason}</span>
                  {tx.order_number && (
                    <span className="ml-2 font-mono text-[#D4A64A]">
                      ({tx.order_number})
                    </span>
                  )}
                  <div className="text-[11px] text-[#E7DCCB]/50 font-mono mt-0.5">
                    {tx.created_at.slice(0, 16).replace("T", " ")} · {tx.actor_email}
                  </div>
                </div>
                <div className="text-right font-mono tabular-nums">
                  <span
                    className={`font-bold ${
                      tx.change_qty >= 0 ? "text-emerald-400" : "text-red-300"
                    }`}
                  >
                    {tx.change_qty >= 0 ? `+${tx.change_qty}` : tx.change_qty}
                  </span>
                  <div className="text-[11px] text-[#E7DCCB]/60">
                    {tx.previous_stock} → {tx.new_stock}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
