# Complete Project Development Progress Audit — Imanya Fancy Goods

**Audit Date:** 2026-12-03  
**Repository:** `https://github.com/heshankanishka831-cmd/Imanya-fancy-goods.git`  
**Audited Branch / Commit:** `Developer` (`b66fd06`, synced with `origin/Developer`)  
**Audit Scope:** Full source-code, database migration, Git history, documentation, and verification audit (zero source code files modified).

---

## 1. Project Overview

**Imanya Fancy Goods** is a full-stack web application for import, wholesale/retail fancy goods distribution, customer e-commerce (authenticated and guest checkout), WhatsApp-assisted bank-transfer order confirmation, and internal business administration.

### Architecture & Verified Tech Stack

| Layer | Verified Implementation |
|---|---|
| **Backend** | **Go `1.27.4`** (`backend/go.mod`), **Gin `v1.12.0`**, **GORM `v1.31.2`** (`gorm.io/driver/postgres v1.6.3`, `pgx/v5 v5.10.0`), **Casbin `v3.8.1`** + `gorm-adapter/v3 v3.41.0`, **JWT (`golang-jwt/jwt/v5 v5.3.1`)**, **bcrypt (`golang.org/x/crypto v0.48.0`)**, **Uber Zap `v1.28.0`**, **Testify `v1.11.1`**, SQLite (`glebarez/sqlite v1.11.0`) for in-memory unit tests |
| **Frontend** | **React `18.3.1`**, **TypeScript `5.7.3`**, **Vite `6.1.0`**, **React Router `v6.28.2`**, **Axios `1.7.9`**, **Tailwind CSS `3.4.17`**, **Lucide React `v0.475.0`** (`frontend/package.json`) |
| **Database** | **PostgreSQL** (shared Neon PostgreSQL in `backend/.env.example`, or local PostgreSQL `18+`); 14 sequential SQL migration pairs (`000001`–`000014`) in `backend/migrations/` |
| **Integrations** | Gmail SMTP (`smtp.gmail.com:587` STARTTLS) for Email OTPs; WhatsApp Click-to-Chat (`wa.me`) + optional Meta WhatsApp Business Cloud API (`graph.facebook.com/v19.0`); optional backend-served SPA with server-side SEO/Open Graph injection (`FRONTEND_DIST_DIR`); Vercel SPA routing (`frontend/vercel.json`) |

### Architectural Pattern
- **Backend (`backend/internal/`):** Modular Monolith organized by business domain (`audit`, `auth`, `carts`, `catalog`, `customers`, `inventory`, `loyalty`, `orders`, `otp`, `procurement`, `reports`, `storefront`, `suppliers`, `users`, `whatsapp`) with `Handler -> Service -> Repository -> Model` layering, shared `platform/` utilities, and centralized dependency wiring in `backend/internal/app/app.go` and `backend/internal/app/router.go`.
- **Frontend (`frontend/src/`):** Feature-based React SPA (`features/*`, `layouts/*`, `components/*`, `seo/*`, `config/store.ts`, `services/*`) using React Context (`AuthContext`, `CartContext`, `WishlistContext`), lazy-loaded routes in `frontend/src/app/App.tsx`, and Axios interceptors (`Bearer` JWT + `X-Session-ID`).

---

## 2. Development Timeline

Git history contains **112 commits** across `main` (24 commits) and `Developer` (88 additional commits via PRs #2–#4 and #6–#11; note PR #5 is absent from commit titles).

| Phase | Date Range | Authors | Milestones & Features Introduced |
|---|---|---|---|
| **Phase 1: Core ERP Foundation & Rebranding** | 2026-11-19 (09:39–12:30) | Heshan Menikge | Initial Go/Gin + React/TS Import & Wholesale Distribution platform (`89b2e08`), Casbin v3 RBAC + PostgreSQL schema verification (`229b0ff`), branding to **Imanya Fancy Goods**, fancy goods categories, LKR integer formatting, unified login with role-based redirect, staff user creation, demo-data cleanup, inline category creation in `ProductModal`, and removal of Suppliers from the Super Admin sidebar (`f1ca52d`). |
| **Phase 2: Executive Dashboard & B2B Storefront** | 2026-11-19 (13:43–14:45) | Heshan Menikge | Up to 5 product images, granular RBAC adjustments + admin audit access (`3a6fd52`), SVG spline revenue/volume charts and live stock watchdog (`82593ad`, `8601f70`), enterprise B2B storefront redesign (`118adde`), customer portal with order tracking, invoices, and WhatsApp slip messaging (`6638d6b`). |
| **Phase 3: Security, OTP, Guest Checkout & Payment Verification** | 2026-11-26 – 2026-11-30 | Heshan Menikge | Consolidates migrations `000003`–`000012` + `000002_performance_indexes` (`66f6acc`, `3041ef2` on `main`): Loyalty & Membership (`BRONZE`–`PLATINUM`), customer management & structured addresses, product MOQ, time-windowed discounts, Gmail SMTP Email OTP registration & email change, customer profile photo upload (`<=5 MB`), unauthenticated guest checkout with idempotency & token/phone tracking, WhatsApp payment status workflow (`PAYMENT_PENDING`, `RECEIPT_RECEIVED`, `PAYMENT_VERIFIED`, `PAYMENT_REJECTED`) + webhook, and test/audit documentation under `docs/`. |
| **Phase 4: SEO Pages, Server Link Previews & Boolean Bug Fixes** | 2026-12-01 (10:19–11:33) | Dipna Wijesinghe | **PR #2 (`3caa8f9`)**: Renumbered duplicate `000002` performance indexes to `000013`; added `/products/:slug`, `/categories/:slug`, `/sitemap.xml`, `robots.txt`, JSON-LD structured data, `<Seo>`/`RouteSeo`, and fixed `is_active=false` persistence on products/categories.<br>**PR #3 (`4f120fb`)**: Added `backend/internal/storefront` to serve `frontend/dist` with server-injected SEO/Open Graph tags, 301 redirects (`/home`, `/products`), and HTTP 404s for missing pages.<br>**PR #4 (`b771308`)**: Fixed GORM `default:true` struct tag bugs so `is_active=false` and `delivery_same_as_residential=false` persist on suppliers, users, and customers (`bool_defaults_test.go`). |
| **Phase 5: Password Reset, Shipping Records, Tests & Info Pages** | 2026-12-01 – 2026-12-02 | Dipna Wijesinghe | **PR #6 (`1c74e57`)**: Customer forgot-password & OTP reset flow (`/forgot-password`, rate-limited endpoints, account-enumeration decoy responses).<br>**PR #7 (`c62f174`)**: Migration `000014` (`courier_name`, `tracking_number`, `tracking_url`, `shipping_notes`, `shipped_at`, `delivered_at`), `SHIPPED` order status with stock deduction at dispatch, `PUT /orders/:id/shipping`, admin shipping panel, and customer/guest tracking display.<br>**PR #8 (`4811c01`)**: Updated `README.md` (Neon setup) and `docs/FINAL_IMPLEMENTATION_STATUS.md`.<br>**PR #9 (`9fe019c`)**: Fixed PO update saving nested associations (`e64fea5`) and all-time sales report SQL crash (`39ec128`), and added SQLite unit tests for procurement, suppliers, users, and reports.<br>**PR #10 (`b85d182`)**: Centralized `frontend/src/config/store.ts`, added `/faq`, `/shipping`, and `/about` pages with `FAQPage` JSON-LD, footer links, and sitemap entries. |
| **Phase 6: Vercel SPA Deployment Config** | 2026-12-03 (09:25–09:29) | Dipna Wijesinghe, Heshan Menikge | **PR #11 (`b66fd06`)**: Added `frontend/vercel.json` rewrite (`/(.*) -> /index.html`) for SPA routing on Vercel. |

---

## 3. Complete Frontend Feature Audit

### 3.1 Storefront, Product Catalog, Search & Filtering
- **Implementation:** `frontend/src/features/customer/CustomerDashboardPage.tsx`, `CustomerHomePage.tsx`, `ProductCard.tsx`, `ProductDetails.tsx`, `ProductQuickViewModal.tsx`, `ProductListingToolbar.tsx`, `frontend/src/features/storefront/ProductPage.tsx`, `CategoryPage.tsx`, `frontend/src/components/shared/Navbar.tsx`.
- **Capabilities:**
  - Storefront home (`/`), catalog (`/shop`), categories (`/categories`), standalone SEO product pages (`/products/:slug`), and paginated category pages (`/categories/:slug`).
  - Product cards link to `/products/:slug`, display primary images, stock availability, MOQ badge, discount percentage badge, and strikethrough regular pricing.
  - Search bar in `Navbar.tsx` redirects to `/shop?search=...`. `ProductListingToolbar.tsx` filters by category, search text, in-stock only, discounted only, min/max price, and sorting (`featured`, `price-asc`, `price-desc`, `name-asc`, `stock-desc`).
  - Cross-tab catalog synchronization via `BroadcastChannel` (`frontend/src/utils/catalogSync.ts`).
- **Caveats / Observations:**
  - `CustomerDashboardPage.tsx` fetches `publicApi.getProducts({ limit: 200 })` and performs search/filtering/sorting client-side, so catalogs exceeding 200 products will be truncated on `/shop`.
  - Unused legacy component `frontend/src/features/storefront/StorefrontPage.tsx` remains in the repository (not routed in `App.tsx`).

### 3.2 Shopping Cart, Wishlist & Guest/Customer Checkout
- **Implementation:** `CartContext.tsx`, `CartDrawer.tsx`, `CartPage.tsx`, `GuestCheckoutPage.tsx`, `CheckoutModal.tsx`, `OrderConfirmationPage.tsx`, `WishlistContext.tsx`, `WishlistDrawer.tsx`.
- **Capabilities:**
  - `CartContext.tsx` persists guest sessions using `X-Session-ID` in `localStorage` (`frontend/src/services/api.ts`), avoids auto-opening the drawer on add-to-cart, shows a confirmation toast with `/cart` link, and tracks free-shipping threshold from `FREE_SHIPPING_THRESHOLD` (`Rs. 25,000` in `config/store.ts`).
  - `/cart` (`CartPage.tsx`) enforces MOQ and available stock bounds, displays discount savings, and routes to `/checkout`.
  - `/checkout` (`GuestCheckoutPage.tsx`) supports **unauthenticated guest checkout** (`POST /guest/orders`) with UUID `idempotency_key` and **authenticated customer checkout** (`POST /public/checkout`), pre-filling saved customer profile/address fields.
  - `/order-confirmation/:orderNumber` & `/track-order` (`OrderConfirmationPage.tsx`) display order summary, WhatsApp payment confirmation button, payment status badge, and courier/tracking info (`courier_name`, `tracking_number`, `tracking_url`, `shipped_at`, `delivered_at`).
  - **Wishlist:** Client-only `localStorage` persistence synced via `BroadcastChannel`; no backend DB sync.
- **Caveats / Issues:**
  - **Critical Backend Interaction:** Authenticated customer cart operations currently fail FK constraints in PostgreSQL (`carts.customer_id` receives `users.id` instead of `customers.id`; see Section 11).

### 3.3 Authentication, Registration, Password Reset & Customer Portal
- **Implementation:** `AuthContext.tsx`, `ProtectedRoute.tsx`, `LoginPage.tsx`, `RegisterPage.tsx`, `ForgotPasswordPage.tsx`, `EmailOTPVerificationPanel.tsx`, `CustomerProfileSection.tsx`, `OrderHistorySection.tsx`, `MembershipCard.tsx`.
- **Capabilities:**
  - Single login form (`/login`) redirecting staff (`Super Administrator`, `Inventory Manager`, `Order Manager`) to `/admin/dashboard` and `Customer` to `/`. Protected against malformed `localStorage` via `safeParseStorage` and handles `401` expiry via `auth:expired` custom events.
  - Registration (`/register`) uses two-step Gmail SMTP 6-digit OTP verification (`initiate` -> `verify-otp` / `resend-otp` with 60s countdown).
  - Forgot Password (`/forgot-password`) sends a 6-digit reset OTP and resets the customer password (`requestPasswordReset` -> `resetPassword`).
  - Customer Profile (`/profile`) supports editing personal details, separate residential & delivery addresses, OTP-gated email change, password change, and circular profile photo upload/replacement/removal (`<=5 MB`).
  - Customer Orders (`/orders`) displays summary KPIs, search, status tabs, printable invoice modal, one-click reorder, WhatsApp payment slip button, and shipment courier/tracking details.
  - Membership (`/membership`) shows tier badge (`BRONZE`–`PLATINUM`), lifetime spend, and progress bar toward next tier.
- **Caveat:** `OrderHistorySection.tsx` computes its summary "Lifetime Purchases" from all non-`CANCELLED` orders (including `PENDING`), whereas the backend Loyalty module excludes `PENDING` orders.

### 3.4 Admin Dashboard & Management Pages
- **Implementation:** `AdminLayout.tsx`, `Sidebar.tsx`, `AdminHeader.tsx`, `DashboardPage.tsx`, `MembershipSettingsModal.tsx`, `ProductListPage.tsx`, `ProductModal.tsx`, `CategoryListPage.tsx`, `CategoryModal.tsx`, `InventoryPage.tsx`, `StockAdjustmentModal.tsx`, `OrderListPage.tsx`, `OrderDetailModal.tsx`, `CustomerListPage.tsx`, `CustomerDetailModal.tsx`, `CustomerEditModal.tsx`, `CustomerResetPasswordModal.tsx`, `UserListPage.tsx`, `UserModal.tsx`, `ReportsPage.tsx`, `AuditLogPage.tsx`, `SupplierListPage.tsx`, `PurchaseOrderListPage.tsx`.
- **Capabilities:**
  - `DashboardPage.tsx`: Live DB KPIs, 7-day SVG spline revenue/volume charts, low-stock watchdog, recent orders table, and Loyalty tier management + threshold settings modal.
  - Catalog & Inventory: Full product CRUD (with MOQ, time-windowed percentage discounts, up to 5 images, inline category creation), category CRUD, stock adjustments, and movement ledger.
  - Orders (`OrderListPage.tsx`, `OrderDetailModal.tsx`): Filter by guest vs registered customer, status (including `SHIPPED`), and payment status; verify/reject WhatsApp payment receipts; save courier/tracking details; update fulfillment status; retry Cloud API notifications.
  - Customers, Staff & Audit: Admin customer search/edit/status toggle/password reset; Super Admin staff user management; audit log viewer; Sales/Inventory/Procurement reports with browser print-to-PDF (`window.print()`).
- **Important Gap:**
  - Routes `/admin/suppliers` (`SupplierListPage.tsx`) and `/admin/procurement` (`PurchaseOrderListPage.tsx`) are mounted in `App.tsx`, **but omitted from `Sidebar.tsx`** (`links` array at lines 26–36) following commit `f1ca52d`, making Supplier & PO management unreachable from sidebar navigation.

### 3.5 Information Pages, SEO, Mobile Responsiveness, WhatsApp & AI Chatbot
- **Info Pages & Config:** `/faq`, `/shipping`, `/about` (`InfoPages.tsx`, `faqContent.ts`, `config/store.ts`) + footer links (`StorefrontLayout.tsx`).
- **SEO:** `Seo.tsx`, `RouteSeo.tsx`, `JsonLd.tsx`, `structuredData.ts`, `siteConfig.ts`, `index.html`, `frontend/seo/robots.txt`.
- **Mobile Responsiveness:** `index.css` (`overflow-x: clip`), `AdminLayout.tsx` mobile drawer, `Navbar.tsx` responsive compaction, `Modal.tsx` bottom-sheet mobile layout, horizontal `overflow-x-auto` tables.
- **WhatsApp Integration:** Floating `WhatsAppWidget.tsx`, `ContactUsModal.tsx` (bank transfer details), `utils/whatsapp.ts`, and per-order `wa.me` links. *Minor inconsistency:* `ContactUsModal.tsx` still hardcodes `+94 11 234 5678` and `https://wa.me/message/DP4D3LSUQPX6L1`, whereas `config/store.ts` and `WhatsAppWidget.tsx` use `+94 76 661 1606` (`https://wa.me/94766611606`).
- **AI Chatbot:** **NOT IMPLEMENTED.** A full codebase search across `frontend/src` and `backend/internal` confirmed zero AI/chatbot components, SDKs, or endpoints exist. Support is handled exclusively via WhatsApp links and static `/faq`.

---

## 4. Complete Backend Feature Audit

### 4.1 Architecture, Configuration, Middleware & Logging
- **Config (`internal/config/config.go`):** Multi-path `.env` loader prioritizing OS env -> `backend/.env` -> root `.env`, ignoring empty values so blank fallbacks do not shadow populated keys. Loads Server, DB, JWT, WhatsApp, Upload, CORS, `SITE_URL`, `FRONTEND_DIST_DIR`, and SMTP settings.
- **Middleware (`internal/platform/middleware/`):**
  - `LoggingMiddleware`: Generates/propagates `X-Request-ID`, logs method/path/status/duration/IP via Uber Zap (`zap.go`).
  - `RecoveryMiddleware`: Recovers panics and returns standardized `500 INTERNAL_SERVER_ERROR`.
  - `CORSMiddleware`: Configurable origins (`CORS_ALLOWED_ORIGINS`), exposes `X-Request-ID`, allows `Authorization` and `X-Session-ID`.
  - `RateLimitMiddleware`: In-memory per-IP sliding window limiter with `Retry-After` headers applied to registration OTP (`10`/`15`/`8` per 10m), forgot/reset password (`6`/`10` per 10m), email change OTP (`8`/`15`/`8` per 10m), guest checkout (`10` per 10m), and guest tracking (`30` per 10m). *(Note: Login `/auth/login` is NOT rate-limited.)*
  - `AuthMiddleware`, `OptionalAuthMiddleware`, `RequireExactRole("Customer")`: HS256 JWT validation.
  - `CasbinService` (`casbin.go`): Casbin v3 + `gorm-adapter/v3` backed by `casbin_rule` table, with `Super Administrator` bypass in matcher and an explicit code-level `GET /api/v1/audit-logs` allow check for all admin/manager roles.

### 4.2 Domain Modules & API Endpoints (`backend/internal/app/router.go`)

| Module | Handler / Service | Endpoints | Key Business Rules & Status |
|---|---|---|---|
| **Health & SEO** | `router.go`, `SitemapHandler`, `storefront.Handler` | `GET /api/v1/health`<br>`GET /sitemap.xml`<br>`NoRoute` (when `FRONTEND_DIST_DIR` set) | Dynamic XML sitemap of static pages + active categories/products; SSR-like HTML meta/Open Graph injection, 301 redirects, and 404s. **COMPLETED.** |
| **Auth & Password Reset** | `AuthHandler`, `AuthService`, `password_reset.go` | `POST /auth/login`<br>`POST /auth/register` & `/auth/customer/register` (blocked)<br>`POST /auth/customer/register/{initiate,verify-otp,resend-otp}`<br>`POST /auth/customer/password/{forgot,reset}` | Bcrypt password verification; email-as-username OTP-gated customer signup; forgot-password returns identical decoy challenge for unknown/inactive/staff emails. **COMPLETED** (live PostgreSQL integration skipped offline). |
| **Email OTP & Mailer** | `OTPService`, `smtpMailer` | *(Internal service used by Auth & Customers)* | 6-digit `crypto/rand` OTPs **hashed with `bcrypt`** (not SHA-256), 5-min TTL, 5 max attempts, 60s cooldown, 5 max resends; sends email *before* persisting OTP row; 3-attempt transient dial retry via Gmail STARTTLS. **COMPLETED.** |
| **Catalog & Storage** | `CategoryHandler`, `ProductHandler`, `PublicCatalogHandler`, `DiskStorage` | `GET /public/categories`, `/public/categories/:slug`<br>`GET /public/products`, `/public/products/:id` (UUID or slug)<br>`CRUD /categories`, `CRUD /products`, `POST/DELETE /products/:id/images` | Slug lookups, MOQ (`>=1`), time-windowed `EffectivePrice()`, max 5 images (`<=5 MB` JPG/PNG/WebP decoded & validated), path-traversal-safe deletion, `X-Content-Type-Options: nosniff`. **HAS ISSUES** (`limit=0` panics in `ListProducts`). |
| **Inventory** | `InventoryHandler`, `InventoryService` | `POST /inventory/adjustments`<br>`GET /inventory/low-stock`<br>`GET /stock-movements` | `SELECT ... FOR UPDATE` row-level locking on `product_stock`, guards against negative stock or dropping below `allocated_stock`, immutable `stock_movements` ledger. **COMPLETED.** |
| **Suppliers & Procurement** | `SupplierHandler`, `ProcurementHandler` | `CRUD /suppliers`<br>`GET/POST /purchase-orders`, `PUT /purchase-orders/:id/status`<br>`POST /goods-receipts` | Supplier deletion protection, PO lifecycle (`DRAFT`->`ORDERED`->`PARTIALLY_RECEIVED`/`COMPLETED`), partial/full goods receipts atomically incrementing `current_stock`. **COMPLETED** (hidden from admin sidebar UI). |
| **Carts** | `CartHandler`, `CartService`, `CartRepository` | `GET /public/cart`<br>`POST /public/cart/items`<br>`PUT /public/cart/items/:itemId`<br>`DELETE /public/cart/items/:itemId` | Session/customer cart merge, MOQ & stock checks, authoritative pricing. **HAS ISSUES** (`userID` passed as `customer_id` violates FK; `UpdateItem`/`DeleteItem` lack ownership check). |
| **Orders, Shipping & WhatsApp** | `OrderHandler`, `OrderService`, `WhatsAppService` | `POST /public/checkout`, `GET /public/orders/:id`, `GET /public/orders/:id/whatsapp`<br>`POST /guest/orders`, `GET /guest/orders/:orderNumber`<br>`GET/POST /webhooks/whatsapp`<br>`GET /customer/orders*`<br>`GET /orders`, `GET /orders/:id`, `PUT /orders/:id/{status,payment,shipping}`, `POST /orders/:id/whatsapp/retry` | Authoritative backend pricing, idempotency keys, constant-time guest token or normalized phone check, payment gate (`PAYMENT_VERIFIED` required before `CONFIRMED`/`PROCESSING`/`SHIPPED`/`COMPLETED`), stock deduction on `SHIPPED` or direct `COMPLETED`, courier/tracking persistence, `wa.me` + optional Cloud API. **HAS ISSUES** (`GetWhatsAppLink` unauthenticated/no ownership check; `WhatsAppWebhookReceive` lacks `X-Hub-Signature-256`; `ListOrders` `limit=0` divide-by-zero). |
| **Customers** | `CustomerHandler`, `CustomerService` | `GET/PUT /customer/profile`<br>`POST/DELETE /customer/profile/photo`<br>`POST /customer/profile/email/{initiate,verify,resend}`<br>`POST /customer/change-password`<br>`GET/PUT /customers*`, `POST /customers/:id/reset-password` | Ownership via JWT `userID`, structured residential & delivery addresses, OTP-verified email change, profile photo upload/cleanup, admin customer management. **COMPLETED.** |
| **Loyalty** | `LoyaltyHandler`, `LoyaltyService` | `GET /public/membership/tiers`<br>`GET /customer/membership`<br>`GET/PUT /membership/settings`, `GET /membership/stats`, `GET /membership/customers`, `POST /membership/recalculate/:id` | Configurable thresholds (`0 < Silver < Gold < Platinum`, default 0 / 100k / 500k / 1M LKR), excludes `PENDING` & `CANCELLED` & guest orders, auto-recalculates on threshold change and order status change. **COMPLETED.** |
| **Users, Reports & Audit** | `UserHandler`, `ReportHandler`, `AuditHandler` | `GET/POST /users`, `PUT /users/:id/status`, `GET /roles`<br>`GET /reports/dashboard`, `GET /reports/sales`<br>`GET /audit-logs` | Staff RBAC user lifecycle, concurrent 6-goroutine dashboard metrics (`sync.WaitGroup`), weekly/monthly/all-time sales report, JSONB audit log trail. **PARTIALLY COMPLETED** (`ReportService` relies on Postgres-specific SQL and lacks CSV export; `DashboardPage` `ProcessingOrders`/`CompletedOrders` exclude `SHIPPED`/`CONFIRMED` counts). |

---

## 5. Database and Migration Audit

### 5.1 Migrations (`backend/migrations/`)
14 sequential `.up.sql` / `.down.sql` pairs exist and run automatically on backend startup (`postgres.go#RunMigrations`) or via `cmd/migrate/main.go`:
1. `000001_init_schema`: Core 20 tables (`roles`, `permissions`, `role_permissions`, `users`, `casbin_rule`, `categories`, `products`, `product_images`, `product_stock`, `stock_movements`, `suppliers`, `purchase_orders`, `purchase_order_items`, `goods_receipts`, `goods_receipt_items`, `customers`, `carts`, `cart_items`, `orders`, `order_items`, `order_status_history`, `audit_logs`) — **22 base tables** with `pgcrypto`, FK constraints, and `CHECK` constraints (`allocated_stock <= current_stock`, `quantity_received <= quantity_ordered`, non-negative prices).
2. `000002_seed_initial_data`: 4 roles, `superadmin` (`admin@imanya.local` / `Admin@123456`), and base `casbin_rule` rows.
3. `000003_loyalty_membership`: Adds `loyalty_settings` table (23rd table), `customers.membership_tier`, `customers.lifetime_spent`, backfill, and Casbin rules.
4. `000004_customer_management`: Adds `first_name`, `last_name`, `residential_address` to `customers` + indexes + Casbin rules.
5. `000005_min_order_quantity`: Adds `products.min_order_quantity` (default `1`).
6. `000006_product_discounts`: Adds `is_discount_enabled`, `discount_percent`, `discount_start_date`, `discount_end_date` to `products`; `original_price`, `discount_percent`, `discount_amount` to `order_items`.
7. `000007_customer_profile_addresses`: Adds 13 structured residential/delivery address columns + `delivery_same_as_residential` to `customers`.
8. `000008_email_otp_verification`: Adds `users.email_verified`, unique `LOWER(email)` index, and `email_otp_verifications` table (24th table).
9. `000009_customer_profile_photo`: Adds `customers.profile_photo_url`.
10. `000010_guest_checkout`: Drops `NOT NULL` on `orders.customer_id`; adds `is_guest`, guest contact/address fields, `guest_access_token`, partial unique `idempotency_key` index, `whatsapp_notification_status`, `whatsapp_notification_error`.
11. `000011_performance_indexes_v2`: Composite indexes on `products`, `orders`, `product_images`, `cart_items`, `carts`.
12. `000012_whatsapp_payment_verification`: Adds `payment_status`, `payment_method`, `payment_notes`, `payment_verified_by`, `payment_verified_at` to `orders`, and `order_payment_history` table (25th table).
13. `000013_performance_indexes`: Renumbered from duplicate `000002` in PR #2; adds 7 composite indexes (`idx_products_cat_active_created`, `idx_orders_customer_created`, `idx_stock_movements_prod_created`, `idx_customers_active_spent`, `idx_cart_items_product_id`, etc.).
14. `000014_order_shipping`: Adds `courier_name`, `tracking_number`, `tracking_url`, `shipping_notes`, `shipped_at`, `delivered_at` and partial index `idx_orders_tracking_number`.

**Total Database Tables:** **25 tables**.

### 5.2 Database Gaps & Incomplete Functionality
- **No Migration Version Tracking Table:** `postgres.go#RunMigrations` re-executes every `*.up.sql` file blindly on every startup (relying on `IF NOT EXISTS` / `ON CONFLICT`). However, `000003_loyalty_membership.up.sql` runs unconditional `UPDATE customers SET lifetime_spent = ...` (without `'SHIPPED'` in its status list!) on **every server restart**, temporarily overwriting `SHIPPED` customers' `lifetime_spent` and `membership_tier` until recalculated!
- **Unused Legacy RBAC Tables:** `permissions` and `role_permissions` (created in `000001`) are unused in runtime authorization; Casbin `casbin_rule` is used instead.
- **Unindexed / Legacy Columns:** `order_items.unit_of_measure` exists in the Go struct (`orders/model/order.go`) — let's note `unit_of_measure` is populated from `Product` on order creation, and `customers.delivery_address` vs structured `del_*` fields are kept in sync by `CustomerService`.
- **No Server-Side Wishlist or Payment Receipt Attachment Tables:** Wishlist is browser-only; payment slips are exchanged via WhatsApp rather than stored in DB/uploads.

---

## 6. Git and Commit History

- **Current Local Branch:** `Developer` (tracking `origin/Developer`).
- **Remote State (`git fetch origin` verified on 2026-12-03):** `origin/Developer` is at `b66fd06` (`2026-12-03 09:29:27 +0530`, *Merge pull request #11 from Dippy2003/feat/vercel-frontend*).
- **Local vs Remote Differences:** **Zero commit difference** between local `Developer` and `origin/Developer`. Local working tree is clean (`nothing to commit, working tree clean`), except local git-ignored `.env` files (`backend/.env`, `frontend/.env`).
- **Local `Developer` vs `main` (`origin/main` at `3041ef2`, 2026-11-30):** `Developer` is **88 commits ahead of `main`**, touching **86 files** (`+5,254 / -691` lines) across PRs #2, #3, #4, #6, #7, #8, #9, #10, and #11.
- **Recent PRs on `Developer`:**
  - **PR #11 (`b66fd06`):** `frontend/vercel.json` SPA rewrite.
  - **PR #10 (`b85d182`):** `config/store.ts`, `/faq`, `/shipping`, `/about` info pages, footer links, sitemap updates.
  - **PR #9 (`9fe019c`):** Procurement/Reports bug fixes + Procurement, Suppliers, Users, Reports test suites.
  - **PR #8 (`4811c01`):** `README.md` & `FINAL_IMPLEMENTATION_STATUS.md` refresh.
  - **PR #7 (`c62f174`):** Migration `000014`, `SHIPPED` status, courier & tracking UI/API.
  - **PR #6 (`1c74e57`):** Customer Forgot-Password OTP flow.
  - **PR #4 (`b771308`):** `is_active=false` GORM persistence fixes.
  - **PR #3 (`4f120fb`):** Server-side storefront SEO/link-preview rendering (`FRONTEND_DIST_DIR`).
  - **PR #2 (`3caa8f9`):** Slug-based `/products/:slug`, `/categories/:slug`, `/sitemap.xml`, `000013` migration.

---

## 7. Testing and Quality Assurance

### 7.1 Direct Verification Executed During This Audit (2026-12-03)
- **Frontend Type-Check (`cd frontend; npx tsc --noEmit`):** **PASSED** (`exit code 0`, zero TypeScript errors). *(Note: `frontend/package.json` contains **zero** unit/component/E2E test scripts or frameworks such as Vitest, Jest, or Playwright.)*
- **Backend Automated Test Suite (`cd backend; go test -v -count=1 ./...` in offline sandbox):**
  - **17 test packages PASSED (`ok`):**
    - `internal/carts/service` (1 test: multi-product cart add/update/remove, MOQ, stock, discounts)
    - `internal/catalog/model` (5 tests: `EffectivePrice` discount windows)
    - `internal/config` (2 tests: SMTP validation & `.env` precedence)
    - `internal/customers/handler` (1 test / 3 subtests: 401/403/customer isolation)
    - `internal/customers/service` (5 tests: photo lifecycle, profile/email OTP, change password, admin reset, status)
    - `internal/inventory/service` (1 test: `AvailableStock`)
    - `internal/loyalty/service` (3 tests: tier determination, thresholds, progression)
    - `internal/orders/service` (6 tests: guest checkout/security, shipping workflow, pickup deduction, WhatsApp payment guard, link config error, authoritative pricing)
    - `internal/otp/service` (1 test / 6 subtests: OTP hash, 5m expiry, 5-attempt lockout, cooldown, SMTP rollback, multi-recipient binding)
    - `internal/platform/email` (6 tests: MIME builder, header injection, config validation, canceled context)
    - `internal/platform/middleware` (1 test: sliding-window rate limiter)
    - `internal/platform/storage` (1 test: save/delete image & traversal block)
    - `internal/procurement/service` (5 tests: PO creation, status rules, goods receipts, validation, listing)
    - `internal/storefront` (8 tests: server-side SEO tag injection, escaping, 404, 301 redirects, static safety)
    - `internal/suppliers/service` (3 tests: create/update, delete rules, listing)
    - `internal/users/service` (3 tests: staff creation, status changes, listing)
    - `internal/whatsapp/service` (8 tests: `wa.me` formatting, SKU fallback, Sinhala Unicode, phone sanitization)
  - **3 PostgreSQL Integration Tests SKIPPED (gracefully when Neon host unreachable):**
    - `TestAuthService_RegistrationEmailAsUsernameAndOTPIntegration` (`internal/auth/service`)
    - `TestCustomerPasswordResetFlow` (`internal/auth/service`)
    - `TestReportsCountOrdersByStatus` (`internal/reports/service`)
  - **2 Packages / 3 Tests FAILED in offline environment (missing `t.Skip` when PostgreSQL unreachable):**
    - `internal/catalog/service`: `TestEndToEndAdminDiscountToCustomerCartCheckoutAndHistory`, `TestPublicSlugLookupsAndSitemap`
    - `internal/platform/database`: `TestFalseBooleansArePersisted`
  - **Packages with `[no test files]`:** `cmd/api`, `cmd/migrate`, `internal/app`, `internal/audit/*`, `internal/auth/handler`, `internal/carts/handler`, `internal/catalog/handler`, `internal/inventory/handler`, `internal/loyalty/handler`, `internal/orders/handler`, `internal/procurement/handler`, `internal/reports/handler`, `internal/suppliers/handler`, `internal/users/handler`.

### 7.2 Historical Reports & Outdated Documentation Audit
Earlier reports in `docs/` (`FUNCTIONAL_TESTING_REPORT.md`, `END_TO_END_TEST_REPORT.md`, `LIVE_INTEGRATION_TEST_REPORT.md`, `MOBILE_RESPONSIVENESS_REPORT.md`, `SHOPPING_CART_IMPLEMENTATION_REPORT.md`, `SMTP_DNS_CONNECTION_FIX_REPORT.md`, `UI_UX_ISSUES_REPORT.md`, `WHATSAPP_ORDER_CHECKOUT_TEST_REPORT.md`) document live browser, SMTP, and PostgreSQL runs from **2026-11-23 to 2026-11-27**, prior to PRs #2–#11.

**Outdated Documentation Identified:**
1. `docs/END_TO_END_TEST_REPORT.md` (line 17): States *"Forgot Password: NOT IMPLEMENTED"*, which is now outdated (implemented in PR #6).
2. `docs/PROJECT_ARCHITECTURE.md`: Lists `22 Tables + Indexes (000001..000011 migrations)` and omits `storefront` SSR module, `sitemap_handler`, `ForgotPasswordPage`, `InfoPages`, and migrations `000012`–`000014`.
3. `README.md` (line 29 & 51) & `docs/COMPLETE_SYSTEM_WORKFLOW.md` (line 64): Reference `000001`–`000011` migrations, local DB `wholesale_management`, and *"SHA-256 hashed email OTP verification"*, whereas migrations now go to `000014` and `otp_service.go` actually uses **`bcrypt`** (`bcrypt.GenerateFromPassword`), not SHA-256.
4. `PROJECT_SPECIFICATION.md`: Reflects initial baseline (`distribution_management`, 22 entities) without loyalty, OTP, guest checkout, payment verification, shipping, or SEO additions.

---

## 8. Completed Feature List (`COMPLETED`)

- Admin & Customer JWT Authentication + Casbin v3 RBAC (`users`, `roles`, `casbin_rule`)
- Gmail SMTP Email OTP Registration, Email Change & Forgot-Password Reset (bcrypt-hashed OTPs, rate-limited, decoy responses)
- Product Catalog, Categories, MOQ, Time-Windowed Discounts & Image Upload (`<=5 MB`, 5 images max, `nosniff`)
- Inventory Stock Balances (`SELECT ... FOR UPDATE`), Adjustments & Movement Ledger
- Customer Profile Management, Structured Residential/Delivery Addresses & Profile Photo Lifecycle
- Guest Checkout, Idempotency Keys, Token/Phone Order Tracking & Admin Guest/Registered Filtering
- WhatsApp Click-to-Chat (`wa.me`) Order Links & Payment Verification Gate (`PAYMENT_PENDING` -> `PAYMENT_VERIFIED`)
- Order Shipping Records, Courier Tracking & `SHIPPED` Dispatch Stock Deduction (`000014`)
- Customer Loyalty & Membership Ranking (`BRONZE`–`PLATINUM` with configurable thresholds)
- SEO Product/Category Slug Pages, JSON-LD Structured Data, Dynamic `/sitemap.xml`, `robots.txt` & Server-Side Link Previews (`FRONTEND_DIST_DIR`)
- Static Store Information Pages (`/faq`, `/shipping`, `/about`) & Vercel SPA Config (`vercel.json`)
- Audit Log Recording & Admin Viewer

---

## 9. Partially Completed Feature List (`PARTIALLY COMPLETED` / `NEEDS TESTING` / `NOT IMPLEMENTED`)

### PARTIALLY COMPLETED
- **Sales & Executive Reporting:** Dashboard KPIs and Sales/Inventory/Procurement print-to-PDF work, but CSV export is absent, `GetDashboardMetrics` excludes `SHIPPED`/`CONFIRMED` from `ProcessingOrders`/`CompletedOrders` counters, and `GetSalesReport` counts `PENDING` orders in `totalRevenue` while `GetDashboardMetrics` excludes them.
- **Registered Customer Cart & Checkout (`HAS ISSUES`):** Implemented in code, but blocked by `users.id` vs `customers.id` FK mismatch on `carts.customer_id` (also previously unverified in live browser tests per `SHOPPING_CART_IMPLEMENTATION_REPORT.md`).
- **Suppliers & Procurement Module:** Backend + tests + React pages exist, but `Sidebar.tsx` omits links to `/admin/suppliers` and `/admin/procurement`.
- **Wishlist:** Client-side `localStorage` + `BroadcastChannel` only; no server-side persistence.

### NEEDS TESTING / CONFIGURATION
- **WhatsApp Business Cloud API & Webhook (`HAS ISSUES`):** Code exists, but live Meta Cloud API tokens (`WHATSAPP_CLOUD_API_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_WEBHOOK_VERIFY_TOKEN`) are not configured; orders currently default to `LINK_READY`.
- **Live PostgreSQL Integration & Production Build Verification:** `catalog/service` and `platform/database` tests require live Neon/Postgres access, and `npm run build` / Playwright browser regression tests have not been re-run after PRs #6–#11.
- **Server-Side Link Previews (`FRONTEND_DIST_DIR`):** Tested via Go `httptest`, requires live public domain verification with Meta Sharing Debugger.

### NOT IMPLEMENTED
- **AI Chatbot** (no AI/LLM/chatbot implementation anywhere in frontend or backend)
- **Automated Frontend Tests** (no Vitest/Jest/React Testing Library/Playwright suite)
- **In-App Payment Receipt Upload** (receipts are sent externally via WhatsApp)
- **CSV / Excel Export** in Reports
- **Staff Self-Service Password Reset** (admin-managed only)
- **CI/CD Pipeline** (no `.github/workflows` present)

---

## 10. Pending Development Tasks

1. **Fix critical authenticated cart FK bug** (`users.id` vs `customers.id`).
2. **Patch security & panic bugs** (cart item ownership, WhatsApp link auth, Meta webhook HMAC signature, `limit=0` division-by-zero, login rate limit).
3. **Fix `000003` migration re-execution side effect** (add migration version tracking and include `'SHIPPED'` in `000003` backfill if kept).
4. **Restore or decide on Suppliers & Procurement navigation** in `Sidebar.tsx`, and clean up unused `StorefrontPage.tsx` / inconsistent `ContactUsModal.tsx` phone/WhatsApp URL.
5. **Add `t.Skip` guard** to Postgres-only tests in `catalog/service` and `platform/database` for offline test runs, plus add HTTP handler & frontend tests.
6. **Align documentation** (`README.md`, `END_TO_END_TEST_REPORT.md`, `PROJECT_ARCHITECTURE.md`) with `000014`, `bcrypt` OTPs, and current features.
7. **Decide on missing product features**: AI Chatbot, In-app slip upload, CSV exports, Wishlist DB sync.

---

## 11. Known Issues and Bugs (Code-Verified)

1. **High — Foreign Key Mismatch on Authenticated Customer Carts (`backend/internal/carts/handler/cart_handler.go#L30-L35`, `backend/internal/orders/handler/order_handler.go#L48-L54`):**  
   `carts.customer_id` has FK `REFERENCES customers(id)` (`000001_init_schema.up.sql#L193`), but `CartHandler.getSessionOrUser` passes `middleware.GetCurrentUserID(c)` (`users.id`) as `customerID`. Creating a cart for a logged-in customer without an existing session cart will fail with a PostgreSQL FK violation; associating an existing session cart silently fails (`_ = ...` in `cart_repo.go#L107`).
2. **High — Unauthenticated / IDOR Access to Order WhatsApp Link (`backend/internal/orders/handler/order_handler.go#L308-L317`):**  
   `GET /api/v1/public/orders/:id/whatsapp` and `GET /api/v1/customer/orders/:id/whatsapp` call `GetWhatsAppLink(id)` without checking ownership or guest token/phone, exposing customer/guest PII (name, phone, address, order items, total) for any known order UUID.
3. **High — Missing Ownership Check on Cart Item Update & Delete (`backend/internal/carts/handler/cart_handler.go#L69-L94`):**  
   `PUT /public/cart/items/:itemId` and `DELETE /public/cart/items/:itemId` do not verify that `itemId` belongs to the caller's `X-Session-ID` or authenticated customer, and `UpdateItem` returns the modified cart payload.
4. **High — Unauthenticated WhatsApp Cloud API Webhook (`backend/internal/orders/handler/order_handler.go#L164-L214`):**  
   Once `WHATSAPP_WEBHOOK_VERIFY_TOKEN` is configured, `POST /api/v1/webhooks/whatsapp` parses incoming JSON without validating Meta's `X-Hub-Signature-256` HMAC header, allowing forged requests with a valid `ORD-YYYYMMDD-*` string to transition `payment_status` to `RECEIPT_RECEIVED`.
5. **Medium — Migration Re-Run Overwrites `SHIPPED` Customer Loyalty Spend (`backend/migrations/000003_loyalty_membership.up.sql#L35-L41`, `postgres.go#L65-L105`):**  
   Every server startup re-executes `000003` because no `schema_migrations` tracking table is used; `000003`'s `UPDATE customers` omits `'SHIPPED'` from its status list (`'CONFIRMED', 'PROCESSING', 'COMPLETED', 'DELIVERED'`), resetting `lifetime_spent` for customers with `SHIPPED` orders on restart until recalculated.
6. **Medium — Divide-by-Zero Panic on `limit=0` (`backend/internal/catalog/handler/public_catalog_handler.go#L39,L57`, `backend/internal/orders/handler/order_handler.go#L257,L297`):**  
   Passing `?limit=0` causes integer divide-by-zero when computing `totalPages` (resulting in HTTP 500 via `RecoveryMiddleware`).
7. **Medium — Missing Rate Limiting on Login (`backend/internal/app/router.go#L83`):**  
   `POST /api/v1/auth/login` has no `RateLimitMiddleware`, leaving it exposed to brute-force attempts (unlike OTP and guest routes).
8. **Low — Hardcoded Inconsistent Contact Info & Unused Legacy Files (`frontend/src/features/customer/components/ContactUsModal.tsx#L115-L119`, `Sidebar.tsx`, `StorefrontPage.tsx`):**  
   `ContactUsModal.tsx` lists `+94 11 234 5678` and `wa.me/message/DP4D3LSUQPX6L1` instead of `config/store.ts` values; `/admin/suppliers` and `/admin/procurement` lack sidebar links; `StorefrontPage.tsx` is dead code; `/shop` caps client-side filtering at 200 products; `OrderHistorySection.tsx` includes `PENDING` orders in its "Lifetime Purchases" card; SQLite test logs show missing `entity_name` column in `audit_logs` mock table during `TestCustomerProfilePhotoLifecycle`.

---

## 12. Recommended Next Development Steps

1. **Immediate Security & Correctness Hotfixes (Priority 1):**
   - Resolve `customers.id` from `users.id` inside `CartHandler` / `CartService` (or pass `userID` into a dedicated `GetCustomerByUserID` lookup) and verify cart ownership on `UpdateItem`/`DeleteItem`.
   - Enforce customer ownership or guest token/phone verification in `OrderHandler.GetWhatsAppLink` (matching `GetOrder`).
   - Add `X-Hub-Signature-256` verification using `WHATSAPP_APP_SECRET` in `WhatsAppWebhookReceive`.
   - Clamp `limit >= 1` in `PublicCatalogHandler.ListProducts` and `OrderHandler.ListOrders`, and add `RateLimitMiddleware` to `POST /auth/login`.
2. **Migration & Loyalty Consistency (Priority 2):**
   - Introduce a `schema_migrations` version table (or `golang-migrate` CLI integration) so historical migrations do not re-execute on every boot, and align `000003` status filters + `ReportService` revenue/status definitions across dashboard and sales reports.
3. **Frontend Cleanup & Admin UX (Priority 3):**
   - Add `/admin/suppliers` and `/admin/procurement` back to `Sidebar.tsx` (gated by `['Super Administrator', 'Inventory Manager']`) or formally deprecate them.
   - Refactor `ContactUsModal.tsx` to read `CONTACT` from `frontend/src/config/store.ts`, remove unused `StorefrontPage.tsx`, and switch `/shop` filtering to server-side pagination if the catalog grows past 200 items.
4. **Testing & CI/CD Hardening (Priority 4):**
   - Guard Postgres-dependent tests (`catalog/service`, `platform/database`) with `t.Skip` when DB is unreachable, add HTTP handler tests for `cart_handler` and `order_handler`, set up Vitest + Playwright smoke tests for frontend routes, and add GitHub Actions CI (`go test`, `tsc`, `vite build`).
5. **Product Roadmap Features (Priority 5):**
   - Configure Meta WhatsApp Cloud API credentials for automated notifications, and scope out the **AI Chatbot** (if required on the storefront) and **In-App Payment Slip Upload** as the next feature milestones.
