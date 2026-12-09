import {
  ArrowLeft,
  ArrowRight,
  Award,
  BarChart3,
  Boxes,
  Calendar,
  CreditCard,
  Filter,
  FolderTree,
  Globe,
  Image as ImageIcon,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  MessageSquareWarning,
  Plus,
  Settings,
  ShoppingBag,
  Sparkles,
  Tag,
  Trash2,
  TrendingUp,
  Truck,
  Upload,
  Users,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import {
  getAdminLoginPath,
  getAdminPortalLabel,
  getMainSiteHref,
  isAdminSubdomain,
} from "../lib/portal";
import { DishImage } from "../components/DishImage";
import {
  InventoryManagerSection,
  MenuManagerSection,
  OrdersManagerSection,
  OverviewSection,
  SettingsFormsSection,
  uploadAdminImage,
  type AdminAnalytics,
  type BlockedSlot,
} from "../components/admin/AdminSections";
import {
  CrmAnalyticsSection,
  CrmAutomationsSection,
  CrmCommunicationsSection,
  CrmCustomersSection,
  CrmDashboardSection,
  CrmFeedbackSection,
  CrmLoyaltySection,
  CrmPromotionsSection,
  CrmSecurityBadgeStrip,
  CrmSegmentationSection,
} from "../components/admin/CrmSections";
import { useAuth } from "../context/AuthContext";
import { useStore } from "../context/StoreContext";
import { apiFetch, formatPKR } from "../lib/api";
import { getSupabaseClient, onSupabaseClientReady } from "../lib/supabase";
import type {
  Category,
  GalleryImage,
  Order,
  Product,
  Reservation,
} from "../types";

type AdminTab =
  | "overview"
  | "menu"
  | "inventory"
  | "categories"
  | "orders"
  | "reservations"
  | "gallery"
  | "delivery"
  | "payment"
  | "restaurant"
  | "reports"
  | "crm-dashboard"
  | "crm-customers"
  | "crm-segmentation"
  | "crm-loyalty"
  | "crm-coupons"
  | "crm-communications"
  | "crm-feedback"
  | "crm-analytics"
  | "crm-automations";

const OPS_ITEMS: {
  id: AdminTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: "overview", label: "Dashboard Overview", icon: LayoutDashboard },
  { id: "menu", label: "Manage Menu", icon: UtensilsCrossed },
  { id: "inventory", label: "Manage Inventory", icon: Boxes },
  { id: "categories", label: "Manage Categories", icon: FolderTree },
  { id: "orders", label: "Manage Orders", icon: ShoppingBag },
  { id: "reservations", label: "Manage Reservations", icon: Calendar },
  { id: "gallery", label: "Manage Gallery", icon: ImageIcon },
  { id: "delivery", label: "Delivery Settings", icon: Truck },
  { id: "payment", label: "Payment Settings", icon: CreditCard },
  { id: "restaurant", label: "Restaurant Settings", icon: Settings },
  { id: "reports", label: "Sales Reports", icon: BarChart3 },
];

const CRM_ITEMS: {
  id: AdminTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: "crm-dashboard", label: "CRM Overview", icon: Users },
  { id: "crm-customers", label: "Customer Profiles 360°", icon: Users },
  { id: "crm-segmentation", label: "Segmentation Rules", icon: Filter },
  { id: "crm-loyalty", label: "Loyalty & Rewards", icon: Award },
  { id: "crm-coupons", label: "Personalized Offers", icon: Tag },
  { id: "crm-communications", label: "Email & WhatsApp", icon: Mail },
  {
    id: "crm-feedback",
    label: "Feedback & Complaints",
    icon: MessageSquareWarning,
  },
  { id: "crm-analytics", label: "CRM Analytics", icon: TrendingUp },
  { id: "crm-automations", label: "Automations & Audit", icon: Sparkles },
];

const ALL_SIDEBAR_ITEMS = [...OPS_ITEMS, ...CRM_ITEMS];

export function AdminDashboardPage() {
  const { user, loading, isAdmin, logout } = useAuth();
  const { settings, refreshStore, showToast } = useStore();
  const navigate = useNavigate();

  const [tab, setTab] = useState<AdminTab>("overview");
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [analytics, setAnalytics] = useState<AdminAnalytics | null>(null);
  const [adminProducts, setAdminProducts] = useState<Product[]>([]);
  const [adminCategories, setAdminCategories] = useState<Category[]>([]);
  const [adminOrders, setAdminOrders] = useState<Order[]>([]);
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [blockedSlots, setBlockedSlots] = useState<BlockedSlot[]>([]);
  const [gallery, setGallery] = useState<GalleryImage[]>([]);
  const [unreadComplaints, setUnreadComplaints] = useState(0);
  const [selectedCrmCustomerId, setSelectedCrmCustomerId] = useState<
    string | null
  >(null);
  const [loadError, setLoadError] = useState("");

  // Inline creation & edit states
  const [catName, setCatName] = useState("");
  const [catDesc, setCatDesc] = useState("");
  const [catSliderImages, setCatSliderImages] = useState<string[]>([]);
  const [catSlideInput, setCatSlideInput] = useState("");
  const [uploadingCatSlide, setUploadingCatSlide] = useState(false);
  const [editingCat, setEditingCat] = useState<Category | null>(null);
  const [editCatSlideInput, setEditCatSlideInput] = useState("");
  const [uploadingEditCatSlide, setUploadingEditCatSlide] = useState(false);
  const [blockDate, setBlockDate] = useState(
    new Date().toISOString().slice(0, 10),
  );
  const [blockTime, setBlockTime] = useState("08:00 PM");
  const [blockReason, setBlockReason] = useState("Private Family Event");
  const [galTitle, setGalTitle] = useState("");
  const [galCat, setGalCat] = useState("Karahi");
  const [galUrl, setGalUrl] = useState("");
  const [editingGal, setEditingGal] = useState<GalleryImage | null>(null);
  const [uploadingGal, setUploadingGal] = useState(false);

  const loadAll = useCallback(async () => {
    if (!isAdmin) return;
    try {
      setLoadError("");
      const [an, prods, cats, ords, resv, slots, gal, crmDash] =
        await Promise.all([
          apiFetch<AdminAnalytics>("/api/admin/analytics"),
          apiFetch<Product[]>("/api/admin/products"),
          apiFetch<Category[]>("/api/admin/categories"),
          apiFetch<Order[]>("/api/admin/orders"),
          apiFetch<Reservation[]>("/api/admin/reservations"),
          apiFetch<BlockedSlot[]>("/api/admin/blocked-slots"),
          apiFetch<GalleryImage[]>("/api/admin/gallery"),
          apiFetch<{ unreadComplaintsCount: number }>(
            "/api/admin/crm/dashboard",
          ),
        ]);
      setAnalytics(an);
      setAdminProducts(prods);
      setAdminCategories(cats);
      setAdminOrders(ords);
      setReservations(resv);
      setBlockedSlots(slots);
      setGallery(gal);
      setUnreadComplaints(crmDash.unreadComplaintsCount || 0);
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : "Failed to load admin data. Ensure Supabase migrations 001–006 have been executed.",
      );
    }
  }, [isAdmin]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (!isAdmin) return;
    let activeChannel: ReturnType<
      NonNullable<ReturnType<typeof getSupabaseClient>>["channel"]
    > | null = null;
    let activeClient = getSupabaseClient();

    const attach = (client: ReturnType<typeof getSupabaseClient>) => {
      if (!client) return;
      if (activeChannel && activeClient) {
        activeClient.removeChannel(activeChannel);
      }
      activeClient = client;
      activeChannel = client
        .channel("admin-realtime-dashboard")
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "orders" },
          () => {
            loadAll().catch(() => {});
          },
        )
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "reservations" },
          () => {
            loadAll().catch(() => {});
          },
        )
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "complaints" },
          () => {
            loadAll().catch(() => {});
          },
        )
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "contact_messages" },
          () => {
            loadAll().catch(() => {});
          },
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
  }, [isAdmin, loadAll]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0B0B0B] flex items-center justify-center text-xs text-[#E7DCCB]/70">
        Verifying administrator permissions...
      </div>
    );
  }
  if (!isAdmin) return <Navigate to={getAdminLoginPath()} replace />;

  const syncAll = async () => {
    await Promise.all([loadAll(), refreshStore()]);
  };

  return (
    <div className="min-h-screen bg-[#0B0B0B] text-white flex">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/75 z-40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Admin Sidebar */}
      <aside
        className={`no-print fixed lg:sticky top-0 left-0 z-50 h-screen w-64 bg-[#171717] border-r border-white/10 flex flex-col transition-transform ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        }`}
      >
        <div className="px-5 py-5 border-b border-white/10 flex items-center justify-between">
          <div>
            <span className="font-display text-lg font-bold text-white">
              LAZAT ADMIN
            </span>
            <p className="text-[11px] text-[#D4A64A] truncate max-w-[180px]">
              {user?.email}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden text-[#E7DCCB]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-4">
          <div className="space-y-1">
            <div className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-widest text-[#D4A64A]">
              Customer CRM
            </div>
            {CRM_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setTab(item.id);
                    setSidebarOpen(false);
                  }}
                  className={`w-full flex items-center justify-between gap-2 px-3.5 py-2 rounded-lg text-xs font-medium transition-colors ${
                    active
                      ? "bg-[#B5121B] text-white"
                      : "text-[#E7DCCB]/80 hover:bg-white/5 hover:text-white"
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.id === "crm-feedback" && unreadComplaints > 0 && (
                    <span className="font-mono text-[10px] font-bold text-[#D4A64A]">
                      {unreadComplaints}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="space-y-1 pt-2 border-t border-white/10">
            <div className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-widest text-[#E7DCCB]/50">
              Restaurant Operations
            </div>
            {OPS_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setTab(item.id);
                    setSidebarOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 px-3.5 py-2 rounded-lg text-xs font-medium transition-colors ${
                    active
                      ? "bg-[#B5121B] text-white"
                      : "text-[#E7DCCB]/80 hover:bg-white/5 hover:text-white"
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>
        </nav>

        <div className="p-3 border-t border-white/10">
          <button
            type="button"
            onClick={async () => {
              await logout();
              navigate(getAdminLoginPath());
            }}
            className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-xs font-medium text-[#E7DCCB] hover:bg-[#710D16]/40 hover:text-white"
          >
            <LogOut className="w-4 h-4" />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="no-print h-16 px-4 sm:px-8 border-b border-white/10 flex items-center justify-between bg-[#0B0B0B]/95 backdrop-blur sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg bg-[#171717] border border-white/10"
            >
              <Menu className="w-4 h-4" />
            </button>
            <span className="text-xs text-[#E7DCCB]/60 truncate">
              Admin /{""}
              <span className="text-white font-semibold">
                {ALL_SIDEBAR_ITEMS.find((i) => i.id === tab)?.label}
              </span>
            </span>
            <span className="hidden xl:inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#171717] border border-white/10 text-[11px] font-mono text-[#D4A64A]">
              <Globe className="w-3 h-3" />
              {getAdminPortalLabel()}
            </span>
          </div>
          <div className="flex items-center gap-3">
            <div className="hidden md:block">
              <CrmSecurityBadgeStrip />
            </div>
            <button
              type="button"
              onClick={() => {
                const href = getMainSiteHref();
                if (isAdminSubdomain() || href.startsWith("http")) {
                  window.location.href = href;
                } else {
                  navigate("/");
                }
              }}
              className="px-3.5 py-1.5 rounded-lg bg-[#171717] border border-white/15 hover:border-[#D4A64A] text-xs font-medium text-[#D4A64A] shrink-0 whitespace-nowrap"
            >
              View Live Website
            </button>
          </div>
        </header>

        <main className="p-4 sm:p-8 flex-1 space-y-6">
          {loadError && (
            <div className="p-4 rounded-xl bg-[#710D16]/40 border border-[#B5121B] flex flex-wrap items-center justify-between gap-3 text-xs text-white">
              <span>{loadError}</span>
              <button
                type="button"
                onClick={() => syncAll()}
                className="px-3 py-1.5 rounded-lg bg-[#0B0B0B] border border-white/20 text-[#D4A64A] font-semibold"
              >
                Retry
              </button>
            </div>
          )}

          {tab === "overview" && <OverviewSection analytics={analytics} />}

          {tab === "menu" && (
            <MenuManagerSection
              products={adminProducts}
              categories={adminCategories}
              onChanged={syncAll}
              showToast={showToast}
            />
          )}

          {tab === "inventory" && (
            <InventoryManagerSection
              onChanged={syncAll}
              showToast={showToast}
            />
          )}

          {tab === "categories" && (
            <div className="space-y-6 max-w-4xl">
              <div>
                <h2 className="font-display text-2xl font-bold">
                  Manage Categories & Image Sliders
                </h2>
                <p className="text-xs text-[#E7DCCB]/65 mt-1">
                  Configure menu categories and curate custom image sliders shown above each category on the Menu page.
                </p>
              </div>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  try {
                    await apiFetch("/api/admin/categories", {
                      method: "POST",
                      body: JSON.stringify({
                        name: catName,
                        description: catDesc,
                        slider_images: catSliderImages,
                        image_url: catSliderImages[0] || "",
                        display_order: adminCategories.length + 1,
                      }),
                    });
                    setCatName("");
                    setCatDesc("");
                    setCatSliderImages([]);
                    setCatSlideInput("");
                    showToast("Category created.");
                    await syncAll();
                  } catch (err) {
                    showToast(
                      err instanceof Error
                        ? err.message
                        : "Unable to create category.",
                    );
                  }
                }}
                className="p-5 rounded-xl bg-[#171717] border border-white/10 space-y-4"
              >
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    required
                    value={catName}
                    onChange={(e) => setCatName(e.target.value)}
                    placeholder="Category Name"
                    className="px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 text-xs text-white"
                  />
                  <input
                    type="text"
                    value={catDesc}
                    onChange={(e) => setCatDesc(e.target.value)}
                    placeholder="Short description"
                    className="px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 text-xs text-white"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-lg bg-[#B5121B] hover:bg-[#710D16] text-white text-xs font-semibold transition-colors"
                  >
                    Add Category
                  </button>
                </div>

                <div className="pt-2 border-t border-white/10 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-[#D4A64A]">
                      Slider Images ({catSliderImages.length})
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={catSlideInput}
                        onChange={(e) => setCatSlideInput(e.target.value)}
                        placeholder="Paste image URL..."
                        className="px-3 py-1.5 rounded-lg bg-[#0B0B0B] border border-white/10 text-xs text-white w-52"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const url = catSlideInput.trim();
                          if (!url) return;
                          if (!catSliderImages.includes(url)) {
                            setCatSliderImages([...catSliderImages, url]);
                          }
                          setCatSlideInput("");
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-[#0B0B0B] border border-white/15 hover:border-[#D4A64A] text-xs text-[#E7DCCB] inline-flex items-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" /> Add URL
                      </button>
                      <label className="px-2.5 py-1.5 rounded-lg bg-[#0B0B0B] border border-white/15 hover:border-[#D4A64A] text-xs text-[#D4A64A] cursor-pointer inline-flex items-center gap-1.5">
                        <Upload className="w-3.5 h-3.5" />
                        <span>{uploadingCatSlide ? "Uploading..." : "Upload Slide"}</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={async (e) => {
                            const f = e.target.files?.[0];
                            if (!f) return;
                            setUploadingCatSlide(true);
                            try {
                              const url = await uploadAdminImage(f, "gallery-images");
                              setCatSliderImages((prev) =>
                                prev.includes(url) ? prev : [...prev, url],
                              );
                              showToast("Slider image uploaded.");
                            } catch (err) {
                              showToast(
                                err instanceof Error
                                  ? err.message
                                  : "Upload failed.",
                              );
                            } finally {
                              setUploadingCatSlide(false);
                            }
                          }}
                        />
                      </label>
                    </div>
                  </div>
                  {catSliderImages.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {catSliderImages.map((url, idx) => (
                        <div
                          key={`${url}-${idx}`}
                          className="relative w-24 h-16 rounded-lg overflow-hidden border border-white/15 bg-[#0B0B0B]"
                        >
                          <DishImage
                            src={url}
                            alt={`Slide ${idx + 1}`}
                            className="w-full h-full object-cover"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setCatSliderImages((prev) =>
                                prev.filter((_, i) => i !== idx),
                              )
                            }
                            className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/80 text-white flex items-center justify-center hover:bg-[#B5121B]"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </form>

              {editingCat && (() => {
                const editSlides =
                  editingCat.slider_images && editingCat.slider_images.length > 0
                    ? editingCat.slider_images
                    : editingCat.image_url
                      ? [editingCat.image_url]
                      : [];
                const setEditSlides = (nextSlides: string[]) =>
                  setEditingCat({
                    ...editingCat,
                    slider_images: nextSlides,
                    image_url: nextSlides[0] || "",
                  });
                const catDishImgs = Array.from(
                  new Set(
                    adminProducts
                      .filter((p) => p.category_id === editingCat.id && p.image_url)
                      .map((p) => p.image_url),
                  ),
                );

                return (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      try {
                        await apiFetch(`/api/admin/categories/${editingCat.id}`, {
                          method: "PATCH",
                          body: JSON.stringify({
                            name: editingCat.name,
                            description: editingCat.description,
                            slider_images: editSlides,
                            image_url: editSlides[0] || "",
                            display_order: editingCat.display_order,
                            is_active: editingCat.is_active,
                          }),
                        });
                        setEditingCat(null);
                        setEditCatSlideInput("");
                        showToast("Category & slider updated.");
                        await syncAll();
                      } catch (err) {
                        showToast(
                          err instanceof Error
                            ? err.message
                            : "Unable to update category.",
                        );
                      }
                    }}
                    className="p-5 rounded-xl bg-[#171717] border border-[#D4A64A]/40 space-y-4 text-xs"
                  >
                    <div className="font-semibold text-[#D4A64A]">
                      Edit Category & Image Slider: {editingCat.name}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <input
                        type="text"
                        required
                        value={editingCat.name}
                        onChange={(e) =>
                          setEditingCat({ ...editingCat, name: e.target.value })
                        }
                        className="px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 text-white"
                      />
                      <input
                        type="text"
                        value={editingCat.description}
                        onChange={(e) =>
                          setEditingCat({
                            ...editingCat,
                            description: e.target.value,
                          })
                        }
                        className="px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 text-white"
                      />
                      <input
                        type="number"
                        min={0}
                        value={editingCat.display_order}
                        onChange={(e) =>
                          setEditingCat({
                            ...editingCat,
                            display_order: Number(e.target.value) || 0,
                          })
                        }
                        className="px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 font-mono text-white"
                      />
                    </div>

                    <div className="p-4 rounded-xl bg-[#0B0B0B] border border-white/10 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-[#E7DCCB]">
                          Category Slider Images ({editSlides.length})
                        </span>
                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type="text"
                            value={editCatSlideInput}
                            onChange={(e) => setEditCatSlideInput(e.target.value)}
                            placeholder="Paste slide image URL..."
                            className="px-3 py-1.5 rounded-lg bg-[#171717] border border-white/10 text-white w-52"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const url = editCatSlideInput.trim();
                              if (!url) return;
                              if (!editSlides.includes(url)) {
                                setEditSlides([...editSlides, url]);
                              }
                              setEditCatSlideInput("");
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-[#171717] border border-white/15 hover:border-[#D4A64A] text-[#E7DCCB] inline-flex items-center gap-1"
                          >
                            <Plus className="w-3.5 h-3.5" /> Add
                          </button>
                          <label className="px-2.5 py-1.5 rounded-lg bg-[#171717] border border-white/15 hover:border-[#D4A64A] text-[#D4A64A] cursor-pointer inline-flex items-center gap-1.5">
                            <Upload className="w-3.5 h-3.5" />
                            <span>
                              {uploadingEditCatSlide ? "Uploading..." : "Upload Slide"}
                            </span>
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={async (e) => {
                                const f = e.target.files?.[0];
                                if (!f) return;
                                setUploadingEditCatSlide(true);
                                try {
                                  const url = await uploadAdminImage(f, "gallery-images");
                                  if (!editSlides.includes(url)) {
                                    setEditSlides([...editSlides, url]);
                                  }
                                  showToast("Slider image uploaded.");
                                } catch (err) {
                                  showToast(
                                    err instanceof Error
                                      ? err.message
                                      : "Upload failed.",
                                  );
                                } finally {
                                  setUploadingEditCatSlide(false);
                                }
                              }}
                            />
                          </label>
                          {catDishImgs.length > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                const merged = Array.from(
                                  new Set([...editSlides, ...catDishImgs]),
                                );
                                setEditSlides(merged);
                                showToast(
                                  `Imported ${catDishImgs.length} dish photos into slider.`,
                                );
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-[#710D16]/40 border border-[#D4A64A]/40 text-[#D4A64A] hover:bg-[#710D16]/70"
                            >
                              Import Dish Photos ({catDishImgs.length})
                            </button>
                          )}
                        </div>
                      </div>

                      {editSlides.length === 0 ? (
                        <p className="text-[11px] text-[#E7DCCB]/55">
                          No custom slides saved yet—the storefront slider currently auto-rotates all active dishes in this category. Upload or import photos above to set a custom slide order.
                        </p>
                      ) : (
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                          {editSlides.map((url, idx) => (
                            <div
                              key={`${url}-${idx}`}
                              className="rounded-lg overflow-hidden border border-white/15 bg-[#171717]"
                            >
                              <div className="aspect-[16/10] bg-[#0B0B0B] relative">
                                <DishImage
                                  src={url}
                                  alt={`Slide ${idx + 1}`}
                                  className="w-full h-full object-cover"
                                />
                                <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-black/75 font-mono text-[10px] text-[#D4A64A]">
                                  #{idx + 1}
                                </span>
                              </div>
                              <div className="p-1.5 flex items-center justify-between">
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    disabled={idx === 0}
                                    onClick={() => {
                                      const next = [...editSlides];
                                      [next[idx - 1], next[idx]] = [
                                        next[idx],
                                        next[idx - 1],
                                      ];
                                      setEditSlides(next);
                                    }}
                                    className="p-1 rounded bg-[#0B0B0B] text-[#E7DCCB] disabled:opacity-30"
                                    aria-label="Move slide left"
                                  >
                                    <ArrowLeft className="w-3 h-3" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={idx === editSlides.length - 1}
                                    onClick={() => {
                                      const next = [...editSlides];
                                      [next[idx + 1], next[idx]] = [
                                        next[idx],
                                        next[idx + 1],
                                      ];
                                      setEditSlides(next);
                                    }}
                                    className="p-1 rounded bg-[#0B0B0B] text-[#E7DCCB] disabled:opacity-30"
                                    aria-label="Move slide right"
                                  >
                                    <ArrowRight className="w-3 h-3" />
                                  </button>
                                </div>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setEditSlides(
                                      editSlides.filter((_, i) => i !== idx),
                                    )
                                  }
                                  className="p-1 text-[#E7DCCB]/60 hover:text-[#B5121B]"
                                  aria-label="Remove slide"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center justify-between pt-1">
                      <label className="inline-flex items-center gap-2 text-[#E7DCCB]">
                        <input
                          type="checkbox"
                          checked={editingCat.is_active}
                          onChange={(e) =>
                            setEditingCat({
                              ...editingCat,
                              is_active: e.target.checked,
                            })
                          }
                        />
                        Active on Menu
                      </label>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingCat(null);
                            setEditCatSlideInput("");
                          }}
                          className="px-3 py-1.5 rounded-lg bg-[#0B0B0B] border border-white/15 text-[#E7DCCB]"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          className="px-4 py-1.5 rounded-lg bg-[#B5121B] text-white font-semibold"
                        >
                          Save Category
                        </button>
                      </div>
                    </div>
                  </form>
                );
              })()}

              <div className="space-y-2.5">
                {adminCategories.map((c) => {
                  const customSlides =
                    c.slider_images && c.slider_images.length > 0
                      ? c.slider_images
                      : c.image_url
                        ? [c.image_url]
                        : [];
                  const dishCount = adminProducts.filter(
                    (p) => p.category_id === c.id,
                  ).length;
                  const previewThumb =
                    customSlides[0] ||
                    adminProducts.find((p) => p.category_id === c.id && p.image_url)
                      ?.image_url ||
                    "";

                  return (
                    <div
                      key={c.id}
                      className="p-4 rounded-xl bg-[#171717] border border-white/10 flex flex-wrap items-center justify-between gap-4"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        {previewThumb ? (
                          <DishImage
                            src={previewThumb}
                            alt={c.name}
                            className="w-16 h-12 rounded-lg object-cover border border-white/10 shrink-0"
                          />
                        ) : (
                          <div className="w-16 h-12 rounded-lg bg-[#0B0B0B] border border-white/10 flex items-center justify-center shrink-0">
                            <ImageIcon className="w-4 h-4 text-[#E7DCCB]/40" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="font-semibold text-sm text-white flex flex-wrap items-center gap-2">
                            <span>{c.name}</span>
                            <span className="font-mono text-[10px] text-[#E7DCCB]/50">
                              #{c.display_order}
                            </span>
                            <span className="px-2 py-0.5 rounded bg-[#0B0B0B] border border-white/10 font-mono text-[10px] text-[#D4A64A]">
                              {customSlides.length > 0
                                ? `${customSlides.length} custom slides`
                                : `${dishCount} dish slides`}
                            </span>
                          </div>
                          <div className="text-xs text-[#E7DCCB]/60 truncate max-w-md">
                            {c.description}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 text-xs">
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await apiFetch(`/api/admin/categories/${c.id}`, {
                                method: "PATCH",
                                body: JSON.stringify({
                                  name: c.name,
                                  description: c.description,
                                  slider_images: customSlides,
                                  image_url: customSlides[0] || "",
                                  display_order: c.display_order,
                                  is_active: !c.is_active,
                                }),
                              });
                              await syncAll();
                              showToast(
                                `${c.name} ${!c.is_active ? "activated" : "hidden"}.`,
                              );
                            } catch (err) {
                              showToast(
                                err instanceof Error
                                  ? err.message
                                  : "Unable to update status",
                              );
                            }
                          }}
                          className={`px-2.5 py-1 rounded text-[11px] font-semibold border ${
                            c.is_active
                              ? "bg-emerald-950/60 border-emerald-600/40 text-emerald-300"
                              : "bg-[#710D16]/40 border-[#B5121B] text-red-200"
                          }`}
                        >
                          {c.is_active ? "Active" : "Hidden"}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingCat({
                              ...c,
                              slider_images: customSlides,
                            });
                            setEditCatSlideInput("");
                          }}
                          className="px-2.5 py-1 rounded bg-[#0B0B0B] border border-white/15 text-[#E7DCCB] hover:border-[#D4A64A]"
                        >
                          Edit & Slider
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await apiFetch(`/api/admin/categories/${c.id}`, {
                                method: "DELETE",
                              });
                              await syncAll();
                              showToast("Category deleted.");
                            } catch (err) {
                              showToast(
                                err instanceof Error
                                  ? err.message
                                  : "Cannot delete",
                              );
                            }
                          }}
                          className="p-1.5 text-[#E7DCCB]/50 hover:text-[#B5121B]"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === "orders" && (
            <OrdersManagerSection
              orders={adminOrders}
              onRefresh={loadAll}
              showToast={showToast}
            />
          )}

          {tab === "crm-dashboard" && (
            <CrmDashboardSection
              onNavigateTab={(t) => setTab(t as AdminTab)}
              onSelectCustomer={(cid) => {
                setSelectedCrmCustomerId(cid);
                setTab("crm-customers");
              }}
            />
          )}

          {tab === "crm-customers" && (
            <CrmCustomersSection
              initialCustomerId={selectedCrmCustomerId}
              onClearInitial={() => setSelectedCrmCustomerId(null)}
              showToast={showToast}
            />
          )}

          {tab === "crm-segmentation" && (
            <CrmSegmentationSection
              onNavigateCustomers={() => setTab("crm-customers")}
              showToast={showToast}
            />
          )}

          {tab === "crm-loyalty" && <CrmLoyaltySection showToast={showToast} />}

          {tab === "crm-coupons" && (
            <CrmPromotionsSection
              products={adminProducts}
              categories={adminCategories}
              showToast={showToast}
            />
          )}

          {tab === "crm-communications" && (
            <CrmCommunicationsSection showToast={showToast} />
          )}

          {tab === "crm-feedback" && (
            <CrmFeedbackSection showToast={showToast} />
          )}

          {tab === "crm-analytics" && <CrmAnalyticsSection />}

          {tab === "crm-automations" && (
            <CrmAutomationsSection showToast={showToast} />
          )}

          {tab === "reservations" && (
            <div className="space-y-8">
              <div className="space-y-4">
                <h2 className="font-display text-2xl font-bold">
                  Manage Reservations
                </h2>
                <div className="overflow-x-auto rounded-xl bg-[#171717] border border-white/10">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="text-left text-[#E7DCCB]/60 border-b border-white/10">
                        <th className="p-3.5">Ref</th>
                        <th className="p-3.5">Guest</th>
                        <th className="p-3.5">Date & Time</th>
                        <th className="p-3.5">Guests</th>
                        <th className="p-3.5">Status</th>
                        <th className="p-3.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {reservations.map((r) => (
                        <tr key={r.id} className="border-b border-white/5">
                          <td className="p-3.5 font-mono text-[#D4A64A]">
                            {r.reference_code}
                          </td>
                          <td className="p-3.5">
                            <div className="text-white font-semibold">
                              {r.customer_name}
                            </div>
                            <div className="text-[11px] text-[#E7DCCB]/60">
                              {r.phone}
                            </div>
                          </td>
                          <td className="p-3.5 font-mono">
                            {r.reservation_date} · {r.reservation_time}
                          </td>
                          <td className="p-3.5 font-mono tabular-nums">
                            {r.guests}
                          </td>
                          <td className="p-3.5 font-semibold text-white">
                            {r.reservation_status}
                          </td>
                          <td className="p-3.5 text-right space-x-2">
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await apiFetch(
                                    `/api/admin/reservations/${r.id}`,
                                    {
                                      method: "PATCH",
                                      body: JSON.stringify({
                                        reservation_status: "Confirmed",
                                      }),
                                    },
                                  );
                                  showToast("Reservation confirmed.");
                                  await loadAll();
                                } catch (err) {
                                  showToast(
                                    err instanceof Error
                                      ? err.message
                                      : "Unable to confirm reservation.",
                                  );
                                }
                              }}
                              className="px-2.5 py-1 rounded bg-emerald-900/50 border border-emerald-600/40 text-emerald-200 font-semibold"
                            >
                              Confirm
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await apiFetch(
                                    `/api/admin/reservations/${r.id}`,
                                    {
                                      method: "PATCH",
                                      body: JSON.stringify({
                                        reservation_status: "Rejected",
                                      }),
                                    },
                                  );
                                  showToast("Reservation rejected.");
                                  await loadAll();
                                } catch (err) {
                                  showToast(
                                    err instanceof Error
                                      ? err.message
                                      : "Unable to reject reservation.",
                                  );
                                }
                              }}
                              className="px-2.5 py-1 rounded bg-[#710D16]/40 border border-[#B5121B] text-red-200 font-semibold"
                            >
                              Reject
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Manage Unavailable Time Slots */}
              <div className="p-6 rounded-xl bg-[#171717] border border-white/10 space-y-4">
                <h3 className="font-display text-lg font-semibold">
                  Block Unavailable Time Slots
                </h3>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    try {
                      await apiFetch("/api/admin/blocked-slots", {
                        method: "POST",
                        body: JSON.stringify({
                          slot_date: blockDate,
                          slot_time: blockTime,
                          reason: blockReason,
                        }),
                      });
                      showToast("Time slot blocked.");
                      await loadAll();
                    } catch (err) {
                      showToast(
                        err instanceof Error
                          ? err.message
                          : "Unable to block time slot.",
                      );
                    }
                  }}
                  className="grid grid-cols-1 sm:grid-cols-4 gap-3"
                >
                  <input
                    type="date"
                    value={blockDate}
                    onChange={(e) => setBlockDate(e.target.value)}
                    className="px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 text-xs text-white"
                  />
                  <select
                    value={blockTime}
                    onChange={(e) => setBlockTime(e.target.value)}
                    className="px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 text-xs text-white"
                  >
                    {[
                      "12:30 PM",
                      "01:30 PM",
                      "02:30 PM",
                      "06:00 PM",
                      "07:00 PM",
                      "08:00 PM",
                      "09:00 PM",
                      "10:00 PM",
                      "11:00 PM",
                    ].map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={blockReason}
                    onChange={(e) => setBlockReason(e.target.value)}
                    placeholder="Reason"
                    className="px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 text-xs text-white"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-lg bg-[#B5121B] text-white text-xs font-semibold"
                  >
                    Block Slot
                  </button>
                </form>

                {blockedSlots.length > 0 && (
                  <div className="space-y-2 pt-2">
                    {blockedSlots.map((bs) => (
                      <div
                        key={bs.id}
                        className="flex items-center justify-between text-xs p-2.5 rounded bg-[#0B0B0B] border border-white/10"
                      >
                        <span className="font-mono text-[#D4A64A]">
                          {bs.slot_date} · {bs.slot_time} — {bs.reason}
                        </span>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await apiFetch(
                                `/api/admin/blocked-slots/${bs.id}`,
                                {
                                  method: "DELETE",
                                },
                              );
                              showToast("Time slot unblocked.");
                              await loadAll();
                            } catch (err) {
                              showToast(
                                err instanceof Error
                                  ? err.message
                                  : "Unable to unblock slot.",
                              );
                            }
                          }}
                          className="text-[#E7DCCB]/60 hover:text-white"
                        >
                          Unblock
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === "gallery" && (
            <div className="space-y-6">
              <h2 className="font-display text-2xl font-bold">
                Manage Gallery
              </h2>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  try {
                    await apiFetch("/api/admin/gallery", {
                      method: "POST",
                      body: JSON.stringify({
                        title: galTitle,
                        category: galCat,
                        image_url: galUrl,
                        display_order: gallery.length + 1,
                      }),
                    });
                    setGalTitle("");
                    setGalUrl("");
                    showToast("Gallery photo published.");
                    await loadAll();
                  } catch (err) {
                    showToast(
                      err instanceof Error
                        ? err.message
                        : "Unable to add photo.",
                    );
                  }
                }}
                className="p-5 rounded-xl bg-[#171717] border border-white/10 space-y-4"
              >
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-center">
                  <input
                    type="text"
                    required
                    value={galTitle}
                    onChange={(e) => setGalTitle(e.target.value)}
                    placeholder="Photo Title"
                    className="px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 text-xs text-white"
                  />
                  <select
                    value={galCat}
                    onChange={(e) => setGalCat(e.target.value)}
                    className="px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 text-xs text-white"
                  >
                    {[
                      "Karahi",
                      "BBQ & Grills",
                      "Traditional Food",
                      "Restaurant Interior",
                      "Family Dining",
                      "Special Platters",
                    ].map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      required
                      value={galUrl}
                      onChange={(e) => setGalUrl(e.target.value)}
                      placeholder="Image URL or upload"
                      className="flex-1 px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 text-xs text-white"
                    />
                    <label className="px-2.5 py-2 rounded-lg bg-[#0B0B0B] border border-white/15 text-xs text-[#D4A64A] cursor-pointer">
                      <Upload className="w-4 h-4" />
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          if (!f) return;
                          setUploadingGal(true);
                          try {
                            setGalUrl(
                              await uploadAdminImage(f, "gallery-images"),
                            );
                            showToast("Gallery photo uploaded.");
                          } catch (err) {
                            showToast(
                              err instanceof Error
                                ? err.message
                                : "Upload failed.",
                            );
                          } finally {
                            setUploadingGal(false);
                          }
                        }}
                      />
                    </label>
                  </div>
                  <button
                    type="submit"
                    disabled={uploadingGal}
                    className="px-4 py-2 rounded-lg bg-[#B5121B] text-white text-xs font-semibold"
                  >
                    {uploadingGal ? "Uploading..." : "Add Photo"}
                  </button>
                </div>

                {galUrl && (
                  <div className="flex items-center gap-3 pt-1">
                    <div className="w-28 aspect-[4/3] rounded-lg overflow-hidden border border-white/15 bg-[#0B0B0B]">
                      <DishImage
                        src={galUrl}
                        alt={galTitle || "Gallery Preview"}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <span className="text-xs text-[#E7DCCB]/70">
                      Live photo preview
                    </span>
                  </div>
                )}
              </form>

              {editingGal && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    try {
                      await apiFetch(`/api/admin/gallery/${editingGal.id}`, {
                        method: "PATCH",
                        body: JSON.stringify({
                          title: editingGal.title,
                          category: editingGal.category,
                          image_url: editingGal.image_url,
                          display_order: editingGal.display_order,
                          is_active: editingGal.is_active !== false,
                        }),
                      });
                      setEditingGal(null);
                      showToast("Gallery photo updated.");
                      await loadAll();
                    } catch (err) {
                      showToast(
                        err instanceof Error
                          ? err.message
                          : "Unable to update photo.",
                      );
                    }
                  }}
                  className="p-5 rounded-xl bg-[#171717] border border-[#D4A64A]/40 space-y-3 text-xs"
                >
                  <div className="font-semibold text-[#D4A64A]">
                    Edit Photo: {editingGal.title}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <input
                      type="text"
                      required
                      value={editingGal.title}
                      onChange={(e) =>
                        setEditingGal({ ...editingGal, title: e.target.value })
                      }
                      className="px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 text-white"
                    />
                    <select
                      value={editingGal.category}
                      onChange={(e) =>
                        setEditingGal({
                          ...editingGal,
                          category: e.target.value,
                        })
                      }
                      className="px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 text-white"
                    >
                      {[
                        "Karahi",
                        "BBQ & Grills",
                        "Traditional Food",
                        "Restaurant Interior",
                        "Family Dining",
                        "Special Platters",
                      ].map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      required
                      value={editingGal.image_url}
                      onChange={(e) =>
                        setEditingGal({
                          ...editingGal,
                          image_url: e.target.value,
                        })
                      }
                      className="px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 text-white"
                    />
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <label className="inline-flex items-center gap-2 text-[#E7DCCB]">
                      <input
                        type="checkbox"
                        checked={editingGal.is_active !== false}
                        onChange={(e) =>
                          setEditingGal({
                            ...editingGal,
                            is_active: e.target.checked,
                          })
                        }
                      />
                      Visible in Public Gallery
                    </label>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingGal(null)}
                        className="px-3 py-1.5 rounded-lg bg-[#0B0B0B] border border-white/15 text-[#E7DCCB]"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="px-4 py-1.5 rounded-lg bg-[#B5121B] text-white font-semibold"
                      >
                        Save Photo
                      </button>
                    </div>
                  </div>
                </form>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {gallery.map((g) => (
                  <div
                    key={g.id}
                    className="rounded-xl bg-[#171717] border border-white/10 overflow-hidden"
                  >
                    <DishImage
                      src={g.image_url}
                      alt={g.title}
                      className="w-full h-44 object-cover"
                    />
                    <div className="p-3.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[11px] text-[#D4A64A]">
                          {g.category}
                        </p>
                        <p className="text-xs font-semibold text-white truncate">
                          {g.title}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0 text-[11px]">
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await apiFetch(`/api/admin/gallery/${g.id}`, {
                                method: "PATCH",
                                body: JSON.stringify({
                                  title: g.title,
                                  category: g.category,
                                  image_url: g.image_url,
                                  display_order: g.display_order,
                                  is_active: g.is_active === false,
                                }),
                              });
                              await loadAll();
                              showToast(
                                `Photo ${g.is_active === false ? "published" : "hidden"}.`,
                              );
                            } catch (err) {
                              showToast(
                                err instanceof Error
                                  ? err.message
                                  : "Unable to update photo.",
                              );
                            }
                          }}
                          className="px-2 py-1 rounded bg-[#0B0B0B] border border-white/15 text-[#E7DCCB]"
                        >
                          {g.is_active === false ? "Hidden" : "Visible"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingGal({ ...g })}
                          className="px-2 py-1 rounded bg-[#0B0B0B] border border-white/15 text-[#E7DCCB] hover:border-[#D4A64A]"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await apiFetch(`/api/admin/gallery/${g.id}`, {
                                method: "DELETE",
                              });
                              await loadAll();
                              showToast("Gallery photo deleted.");
                            } catch (err) {
                              showToast(
                                err instanceof Error
                                  ? err.message
                                  : "Unable to delete photo.",
                              );
                            }
                          }}
                          className="p-1 text-[#E7DCCB]/50 hover:text-[#B5121B]"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {(tab === "delivery" || tab === "payment" || tab === "restaurant") &&
            !settings && (
              <div className="p-6 rounded-xl bg-[#171717] border border-white/10 text-xs text-[#E7DCCB]/75">
                Restaurant settings could not be loaded. Run Supabase migrations
                001–006 and click Retry above.
              </div>
            )}

          {tab === "delivery" && settings && (
            <SettingsFormsSection
              mode="delivery"
              settings={settings}
              onSaved={syncAll}
              showToast={showToast}
            />
          )}

          {tab === "payment" && settings && (
            <SettingsFormsSection
              mode="payment"
              settings={settings}
              onSaved={syncAll}
              showToast={showToast}
            />
          )}

          {tab === "restaurant" && settings && (
            <SettingsFormsSection
              mode="restaurant"
              settings={settings}
              onSaved={syncAll}
              showToast={showToast}
            />
          )}

          {tab === "reports" && analytics && (
            <div className="space-y-6">
              <h2 className="font-display text-2xl font-bold">
                Reports & Analytics
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="p-6 rounded-xl bg-[#171717] border border-white/10 space-y-3">
                  <h3 className="font-display text-lg font-semibold">
                    Revenue by Order Type
                  </h3>
                  {analytics.orderTypeBreakdown.length === 0 ? (
                    <p className="text-xs text-[#E7DCCB]/60">No orders yet.</p>
                  ) : (
                    analytics.orderTypeBreakdown.map((b) => (
                      <div
                        key={b.order_type}
                        className="flex justify-between text-xs py-1.5 border-b border-white/5"
                      >
                        <span className="capitalize">
                          {b.order_type.replace("_", "")}
                        </span>
                        <span className="font-mono text-[#D4A64A] tabular-nums">
                          {b.count} orders · {formatPKR(b.revenue)}
                        </span>
                      </div>
                    ))
                  )}
                </div>

                <div className="p-6 rounded-xl bg-[#171717] border border-white/10 space-y-3">
                  <h3 className="font-display text-lg font-semibold">
                    Revenue by Payment Method
                  </h3>
                  {analytics.paymentMethodBreakdown.length === 0 ? (
                    <p className="text-xs text-[#E7DCCB]/60">
                      No payments yet.
                    </p>
                  ) : (
                    analytics.paymentMethodBreakdown.map((b) => (
                      <div
                        key={b.payment_method}
                        className="flex justify-between text-xs py-1.5 border-b border-white/5"
                      >
                        <span className="uppercase">
                          {b.payment_method.replace("_", "")}
                        </span>
                        <span className="font-mono text-[#D4A64A] tabular-nums">
                          {b.count} orders · {formatPKR(b.revenue)}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
              <OverviewSection analytics={analytics} />
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
