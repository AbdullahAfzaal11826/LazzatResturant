export interface User {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: 'customer' | 'admin' | 'super_admin';
  avatar_url?: string;
  date_of_birth?: string | null;
}

export interface Category {
  id: number;
  slug: string;
  name: string;
  description: string;
  image_url?: string;
  slider_images?: string[];
  display_order: number;
  is_active: boolean;
}

export interface ProductVariant {
  id: number;
  label: string;
  price: number;
  sort_order: number;
}

export type SpiceLevel = 'none' | 'mild' | 'medium' | 'spicy' | 'extra_spicy';

export interface ProductCustomizationOption {
  id: string;
  name: string;
  price: number;
  group?: string;
}

export interface Product {
  id: number;
  category_id: number;
  category_name?: string;
  category_slug?: string;
  slug: string;
  name: string;
  description: string;
  image_url: string;
  price: number;
  discount_price: number | null;
  is_available: boolean;
  is_popular: boolean;
  is_featured: boolean;
  popularity_score: number;
  portion_type: 'karahi' | 'qty' | 'single';
  preparation_time: number;
  variants: ProductVariant[];
  ingredients?: string;
  allergens?: string;
  serving_info?: string;
  spice_level?: SpiceLevel;
  is_vegetarian?: boolean;
  track_inventory?: boolean;
  stock_quantity?: number;
  low_stock_threshold?: number;
  customizations?: ProductCustomizationOption[];
}

export interface CartItem {
  key: string;
  product_id: number;
  name: string;
  image_url: string;
  variant_id: number | null;
  variant_label: string;
  unit_price: number;
  quantity: number;
  special_instructions: string;
  spice_level?: SpiceLevel;
  customization_ids?: string[];
  customization_labels?: string[];
  variants: ProductVariant[];
}

export interface InventoryTransaction {
  id: string;
  product_id: number;
  product_name: string;
  change_qty: number;
  previous_stock: number;
  new_stock: number;
  reason: string;
  order_number: string;
  actor_email: string;
  created_at: string;
}

export interface GatewayStatus {
  provider: 'jazzcash' | 'easypaisa' | 'card' | 'bank_transfer';
  label: string;
  configured: boolean;
  mode: 'live' | 'sandbox';
  notes: string;
}

export interface RestaurantSettings {
  id: number;
  name: string;
  tagline: string;
  logo_url: string;
  address: string;
  phone: string;
  whatsapp: string;
  email: string;
  opening_hours: string;
  delivery_fee: number;
  free_delivery_threshold: number;
  min_order_amount: number;
  dine_in_enabled: boolean;
  prep_time_minutes: number;
  instagram_url: string;
  facebook_url: string;
  jazzcash_enabled: boolean;
  easypaisa_enabled: boolean;
  bank_transfer_enabled: boolean;
  card_enabled: boolean;
  bank_account_title: string;
  bank_name: string;
  bank_iban: string;
  gateways?: GatewayStatus[];
}

export interface OrderItem {
  id: number;
  order_id: number;
  product_id: number | null;
  product_name: string;
  selected_variant: string;
  unit_price: number;
  quantity: number;
  special_instructions: string;
  total_price: number;
  image_url?: string;
}

export type OrderStatus =
  | 'Pending'
  | 'Confirmed'
  | 'Preparing'
  | 'Ready'
  | 'Out for Delivery'
  | 'Delivered'
  | 'Cancelled';

export type PaymentMethod =
  | 'cod'
  | 'cash_pickup'
  | 'jazzcash'
  | 'easypaisa'
  | 'bank_transfer'
  | 'card';

export type PaymentStatus =
  | 'Pending'
  | 'Awaiting Verification'
  | 'Paid'
  | 'Failed'
  | 'Refunded';

export interface Order {
  id: number;
  order_number: string;
  customer_id: string | null;
  customer_name: string;
  customer_phone: string;
  customer_email: string;
  delivery_address: string;
  city: string;
  special_instructions: string;
  order_type: 'delivery' | 'pickup' | 'dine_in';
  payment_method: PaymentMethod;
  payment_status: PaymentStatus;
  order_status: OrderStatus;
  subtotal: number;
  delivery_fee: number;
  discount_amount: number;
  loyalty_points_redeemed?: number;
  loyalty_discount_amount?: number;
  loyalty_points_earned?: number;
  coupon_code: string;
  total_amount: number;
  estimated_minutes: number;
  created_at: string;
  updated_at: string;
  items?: OrderItem[];
  payment?: {
    payment_method: string;
    transaction_reference: string;
    payment_status: string;
    mode: string;
    verified_at: string | null;
  } | null;
}

export interface Reservation {
  id: number;
  reference_code: string;
  customer_id?: string | null;
  customer_name: string;
  phone: string;
  email: string;
  reservation_date: string;
  reservation_time: string;
  guests: number;
  special_request: string;
  reservation_status: 'Pending' | 'Confirmed' | 'Rejected' | 'Completed' | 'Cancelled';
  created_at: string;
}

export interface Review {
  id: number;
  order_id?: number | null;
  order_number?: string | null;
  customer_name: string;
  feedback_type?: 'review' | 'complaint' | 'suggestion';
  rating: number;
  food_rating?: number;
  delivery_rating?: number | null;
  experience_rating?: number;
  review_text: string;
  is_approved?: boolean;
  admin_response?: string;
  created_at: string;
}

export interface GalleryImage {
  id: number;
  title: string;
  category: string;
  description?: string;
  image_url: string;
  display_order: number;
  is_active?: boolean;
  created_at: string;
}

export interface Coupon {
  id: number;
  code: string;
  title?: string;
  discount_type: 'percentage' | 'fixed';
  discount_value: number;
  minimum_order_amount: number;
  maximum_discount?: number | null;
  expiry_date: string | null;
  is_active: boolean;
  used_count: number;
  usage_limit?: number | null;
  per_customer_limit?: number;
  eligibility_type?: string;
  target_customer_id?: string | null;
  target_product_id?: number | null;
  target_category_id?: number | null;
  target_customer_name?: string | null;
  target_product_name?: string | null;
  target_category_name?: string | null;
}

export interface Address {
  id: number;
  customer_id?: string;
  address_title: string;
  complete_address: string;
  city: string;
  delivery_instructions: string;
  is_default: boolean;
}

export type MembershipLevel = 'Bronze' | 'Silver' | 'Gold' | 'VIP';

export interface LoyaltySettings {
  points_per_100_pkr: number;
  point_redemption_value_pkr: number;
  min_redeem_points: number;
  max_redeem_percent: number;
  birthday_bonus_points: number;
  returning_bonus_points: number;
  silver_min_spending: number;
  silver_min_orders: number;
  gold_min_spending: number;
  gold_min_orders: number;
  vip_min_spending: number;
  vip_min_orders: number;
}

export interface LoyaltyTransaction {
  id: number;
  customer_id: string;
  order_id: number | null;
  order_number?: string | null;
  transaction_type: string;
  points: number;
  description: string;
  created_at: string;
}

export interface CommunicationPreferences {
  marketing_consent: boolean;
  email_notifications: boolean;
  whatsapp_notifications: boolean;
  promotional_messages: boolean;
  unsubscribed_at: string | null;
}

export interface CustomerComplaint {
  id: number;
  order_id: number | null;
  order_number?: string | null;
  category: string;
  subject: string;
  description: string;
  severity: 'low' | 'medium' | 'high';
  complaint_status: 'open' | 'in_review' | 'resolved';
  admin_response: string;
  created_at: string;
  resolved_at: string | null;
}

export interface CustomerCrmSummary {
  profile: {
    id: string;
    customer_code: string;
    full_name: string;
    email: string;
    phone: string;
    avatar_url?: string;
    date_of_birth: string;
    membership_level: MembershipLevel;
    loyalty_points: number;
    lifetime_points: number;
    total_orders: number;
    total_spending: number;
    preferred_payment_method: string;
    created_at: string;
  };
  loyaltyConfig: LoyaltySettings;
  loyaltyTransactions: LoyaltyTransaction[];
  communicationPreferences: CommunicationPreferences | null;
  eligibleCoupons: Coupon[];
  deliveredOrders: {
    id: number;
    order_number: string;
    total_amount: number;
    created_at: string;
    order_type: string;
  }[];
  myFeedback: Review[];
  myComplaints: CustomerComplaint[];
}

export interface ContactMessage {
  id: number;
  customer_id: string | null;
  name: string;
  email: string;
  phone: string;
  subject: string;
  message: string;
  status: 'new' | 'in_progress' | 'resolved';
  admin_notes: string;
  created_at: string;
  updated_at: string;
}

