# LAZAT RESTAURANT — Digital Dining & Operations Platform

**LAZAT — Har Niwal Mein Asli Punjabi Zaika**  
Gulberg III, Lahore, Pakistan

## Architecture Overview

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4 (Warm Cream & Espresso Light Mode + Deep Black & Gold Dark Mode toggle, persisted via `lazat_theme`).
- **Backend**: Node.js + Express (`server.ts`, `server/routes/*`) serving REST endpoints, security rate limiting (`server/rateLimit.ts`), dynamic SEO (`/robots.txt`, `/sitemap.xml`), and static production assets on port `3000`.
- **Database & Storage**: Supabase PostgreSQL + Supabase Auth + Supabase Storage (`product-images`, `gallery-images`, `profile-images`), plus optional native CRM & inventory tracking (`001`–`007` SQL migrations in `supabase/migrations/`).

## Core Features

### Customer Storefront
- **Editorial Homepage**: Full-bleed dining hero, signature dishes, interactive category quick-browse, heritage story, culinary gallery preview, verified guest reviews, Lahore location & hours.
- **Intelligent Menu & Dish Modal**: Horizontal category bar with left/right arrows & touch scroll, search, dietary/taste filters (`Most Popular`, `Chef's Selection`, `Vegetarian`, `Non-Vegetarian`, `Spicy Favorites`), spice level selector, server-priced paid add-ons/customizations, stock badges, and favorite saving.
- **Cart, Checkout & Live Tracking**: Slide-over cart drawer + full `/cart` page, dynamic promo/VIP coupons, loyalty points redemption, multi-payment checkout (`COD`, `Cash at Restaurant`, `JazzCash`, `EasyPaisa`, `IBAN Bank Transfer`, `Visa/Mastercard`), and real-time order status tracking (`/track`) via Supabase Realtime with automatic background polling fallback.
- **Customer Account & CRM (`/account`)**: Loyalty points ledger & tiers (`Bronze`, `Silver`, `Gold`, `VIP`), **My Saved Dishes** favorites tab, order history, table reservations, saved addresses, profile photo upload, verified reviews & complaints, and communication consent controls.
- **Table Reservations & Heritage**: Online table booking (`/reservations`) with admin-blocked slot enforcement, culinary gallery (`/gallery`), story (`/about`), and contact form (`/contact`).

### Private Admin Portal
- Intentionally excluded from all public storefront navigation, footer links, and search engine indexing (`Disallow: /admin`, `noindex, nofollow`).
- Accessible directly at `/admin`, `/admin/login`, `/?portal=admin`, or via an `admin.<domain>` subdomain.
- Includes CRM 360°, Loyalty & Promotions, Communications, Feedback & Complaints, Audit Log, Menu Manager (variants, customizations, spice levels, stock thresholds), Category Image Slider editor, Inventory Stock Control (`Manage Inventory` + movement audit log), Orders & Receipt printing, Reservations & Blocked Slots, Gallery CRUD, Payment/Delivery/Restaurant settings, and Sales Reports.

## Database Migrations

SQL schemas are stored in `supabase/migrations/`:
- `001_init_lazat_schema.sql`
- `002_seed_lazat_data.sql`
- `003_storage_buckets.sql`
- `004_crm_loyalty_schema.sql`
- `005_seed_crm_defaults.sql`
- `006_security_rls_hardening.sql`
- `007_inventory_customization_favorites.sql`

## Environment Variable Names

Configure secrets in `.env` (never commit secrets to version control):
- **Core / Database**: `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `PORT`
- **Admin Access**: `ADMIN_USERNAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`
- **Live Payment Gateways (Optional — runs in signed sandbox test mode when omitted)**: `JAZZCASH_MERCHANT_ID`, `JAZZCASH_PASSWORD`, `JAZZCASH_INTEGRITY_SALT`, `JAZZCASH_CHECKOUT_URL`, `EASYPAISA_STORE_ID`, `EASYPAISA_HASH_KEY`, `EASYPAISA_CHECKOUT_URL`, `PAYFAST_MERCHANT_ID`, `PAYFAST_SECURED_KEY`, `PAYFAST_CHECKOUT_URL`
- **External Integrations (Not currently wired; use Supabase by default)**: `MONGODB_URI`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`

## Scripts

```bash
npm run dev     # Start full-stack Vite + Express development server on port 3000
npm run lint    # Run TypeScript typecheck (`tsc --noEmit`)
npm run build   # Build production frontend bundle to dist/
npm start       # Start Express server serving built production bundle
```
