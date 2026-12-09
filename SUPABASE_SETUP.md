# LAZAT RESTAURANT — Supabase Setup & Architecture Guide

This application uses **Supabase** as its permanent backend database, authentication provider, file storage, and real-time engine alongside a Node.js + Express API layer (`server.ts`) for sensitive server-side operations (payment signature verification, atomic order checkout, CRM analytics, campaign dispatch, and admin operations).

---

## 1. Create a Supabase Project

1. Sign in to [Supabase](https://supabase.com/dashboard) and create a new project (e.g., `lazat-restaurant`).
2. Copy your credentials from **Project Settings -> API**:
   - **Project URL** (`https://<project-ref>.supabase.co`)
   - **anon / public key**
   - **service_role key** (Keep strictly secret on the server — NEVER expose in `VITE_*` variables)

---

## 2. Run Database Migrations (`001` through `006`)

Open **SQL Editor -> New query** in the Supabase Dashboard and execute each migration file **in order**:

1. `supabase/migrations/001_initial_schema.sql`
   - Creates 25 normalized PostgreSQL tables (`profiles`, `categories`, `products`, `product_variants`, `customer_addresses`, `orders`, `order_items`, `payments`, `reservations`, `blocked_slots`, `reviews`, `coupons`, `coupon_redemptions`, `loyalty_settings`, `loyalty_accounts`, `loyalty_transactions`, `crm_segmentation_rules`, `customer_preferences`, `gallery_images`, `complaints`, `communication_preferences`, `marketing_campaigns`, `communication_logs`, `crm_audit_logs`, `restaurant_settings`) with foreign keys, check constraints, unique constraints, and indexes.
2. `supabase/migrations/002_rls_functions_triggers.sql`
   - Installs `is_admin()`, `prevent_role_escalation()` trigger (prevents customers from elevating their own role), `handle_new_user()` signup trigger, `recalculate_customer_crm(UUID)`, `place_order_atomic(...)` RPC, `process_order_loyalty_completion(...)` & `reverse_order_loyalty(...)` RPCs, strict Row Level Security (RLS) policies on all 25 tables, and `supabase_realtime` publication.
3. `supabase/migrations/003_storage_and_seed.sql`
   - Provisions public storage buckets (`product-images`, `gallery-images`, `profile-images`) with storage RLS policies, singleton defaults (`restaurant_settings`, `loyalty_settings`, `crm_segmentation_rules`), 7 categories, 7 gallery photos, and starter coupons (`LAZAT10`, `PUNJAB250`).
4. `supabase/migrations/004_seed_menu.sql`
   - Idempotently seeds all **50 authentic Punjabi dishes** and their **product variants** (`Half`, `Full`, `Leg/Chest Piece`, `Brass Glass`, etc.) with matched product photography.
5. `supabase/migrations/005_security_and_contact.sql`
   - Locks down `SECURITY DEFINER` RPCs (`place_order_atomic`, `recalculate_customer_crm`, `process_order_loyalty_completion`, `reverse_order_loyalty`) exclusively to `service_role`, adds the `contact_messages` table with RLS policies, and enables Realtime alerts.
6. `supabase/migrations/006_grant_permissions.sql`
   - Grants required PostgreSQL `SCHEMA`, `TABLE`, and `SEQUENCE` privileges to `service_role`, `authenticated`, and `anon` (matching existing RLS policies and keeping sensitive RPCs locked to `service_role`), then refreshes PostgREST's schema cache.

> Note: When the Node.js backend starts with valid `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`, it also runs an idempotent check (`seedSupabase.ts`) to ensure storage buckets, singletons, categories, and menu items exist.

---

## 3. Configure Environment Variables / Secrets

Set these in your AI Studio **Secrets** panel or `.env` file (see `.env.example`):

### Required Supabase Variables
- `SUPABASE_URL` = `https://pqgtricdzuxswqtxmfrq.supabase.co`
- `SUPABASE_SERVICE_ROLE_KEY` = `<your-service-role-key>` (Server-side secret only — never expose in `VITE_*` or `NEXT_PUBLIC_*`)
- `VITE_SUPABASE_URL` = `https://pqgtricdzuxswqtxmfrq.supabase.co`
- `VITE_SUPABASE_PUBLISHABLE_KEY` (or `VITE_SUPABASE_ANON_KEY` / `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`) = `<your-publishable-or-anon-key>`

### Optional Admin Bootstrap
- `ADMIN_EMAIL` = Initial super-admin email
- `ADMIN_PASSWORD` = Initial super-admin password (minimum 8 chars)

If `ADMIN_EMAIL` and `ADMIN_PASSWORD` are not set in Secrets, visit `/admin/login` after connecting Supabase to claim the first administrator account once (locks automatically after first admin creation).

### Optional Payment & Messaging Integrations
- **JazzCash**: `JAZZCASH_MERCHANT_ID`, `JAZZCASH_PASSWORD`, `JAZZCASH_INTEGRITY_SALT`, `JAZZCASH_ENV`
- **EasyPaisa**: `EASYPAISA_STORE_ID`, `EASYPAISA_HASH_KEY`, `EASYPAISA_ENV`
- **PayFast Cards**: `PAYFAST_MERCHANT_ID`, `PAYFAST_SECURED_KEY`, `PAYFAST_ENV`
- **Resend Email**: `RESEND_API_KEY`, `EMAIL_FROM`
- **WhatsApp Cloud API**: `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ACCESS_TOKEN`

---

## 4. Supabase Auth & Redirect URLs

In **Authentication -> Providers -> Email**:
- Ensure **Email** provider is enabled.
- In **Authentication -> URL Configuration**, add your application URL (e.g. `http://localhost:3000` and your deployed URL) plus `/reset-password` to **Redirect URLs** so Supabase password recovery links route directly back to the Reset Password page.

---

## 5. Supabase Storage Buckets

Migration `003_storage_and_seed.sql` configures 3 buckets:
- `product-images` (Public read; Admin-only write/delete; 5 MB limit; JPG/PNG/WebP)
- `gallery-images` (Public read; Admin-only write/delete; 5 MB limit; JPG/PNG/WebP)
- `profile-images` (Public read; Authenticated customer owns folder `{user_id}/*` or Admin; 2 MB limit; JPG/PNG/WebP)

---

## 6. Supabase Realtime

Migration `002_rls_functions_triggers.sql` adds the following tables to `supabase_realtime`:
- `orders` (live order tracking updates & admin kitchen queue updates)
- `products` & `product_variants` & `categories` (live menu price/availability updates)
- `reservations` (live booking alerts in Admin Dashboard)
- `complaints` (live customer support notifications in Admin CRM)

---

## 7. Schema Relationship Summary

- `auth.users (id)` ──▶ `profiles (id UUID)` ──┬──▶ `customer_addresses`
                                                ├──▶ `loyalty_accounts` & `loyalty_transactions`
                                                ├──▶ `customer_preferences` & `communication_preferences`
                                                ├──▶ `orders (customer_id)` ──▶ `order_items`, `payments`, `coupon_redemptions`
                                                ├──▶ `reservations (customer_id)`
                                                └──▶ `reviews` & `complaints`
- `categories (id)` ──▶ `products (category_id)` ──▶ `product_variants (product_id)`
- `marketing_campaigns (id)` ──▶ `communication_logs (campaign_id)`
