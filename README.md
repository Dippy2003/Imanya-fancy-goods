# Imanya Fancy Goods — Import & Distribution Management System

A full-stack web application for **Imanya Fancy Goods**: importing, wholesale and retail distribution, customer shopping (registered and guest checkout), and business administration.

---

## Technology Stack

A **modular monolith** Go backend with one package per business domain, and a **feature-based React SPA** frontend.

- **Backend (`backend/`)**
  - **Go 1.27** with **Gin**, **GORM** + **PostgreSQL** (`pgx/v5`)
  - **Casbin RBAC** for staff roles, **JWT** (HS256) sessions, **bcrypt** passwords
  - **Email OTP** (bcrypt-hashed 6-digit codes) via Gmail SMTP for registration, email change and password reset
  - **WhatsApp**: prefilled `wa.me` order links, optional WhatsApp Business Cloud API notifications
  - Local disk image storage (`/uploads`) with type sniffing and decode validation
  - **Zap** structured logging with `X-Request-ID`
- **Frontend (`frontend/`)**
  - **React 18**, **TypeScript**, **Vite 6** (dev server on `:5173`, proxying `/api`, `/uploads` and `/sitemap.xml` to `:8081`)
  - **Tailwind CSS**, **Lucide** icons, **React Router v6** with lazy-loaded routes
  - Axios client with JWT injection and `X-Session-ID` guest-cart tracking
- **Database**
  - **PostgreSQL**: the team shares a **Neon** database; a local PostgreSQL also works
  - Versioned SQL migrations `000001`–`000014` in `backend/migrations/`, applied automatically on server start
  - Row locking (`SELECT … FOR UPDATE`) for stock changes

---

## Project Structure

```text
.
├── backend/
│   ├── cmd/api/                # API server entry point
│   ├── cmd/migrate/            # Migration runner
│   ├── internal/
│   │   ├── app/                # Dependency wiring & router
│   │   ├── audit/              # Audit log
│   │   ├── auth/               # Login, JWT, OTP registration, password reset
│   │   ├── carts/              # Session & customer carts
│   │   ├── catalog/            # Categories, products, images, discounts, MOQ, sitemap
│   │   ├── config/             # .env configuration loader
│   │   ├── customers/          # Customer profiles, addresses, photos, admin directory
│   │   ├── inventory/          # Stock balances & movement ledger
│   │   ├── loyalty/            # Membership tiers (BRONZE–PLATINUM)
│   │   ├── orders/             # Checkout, guest orders, status workflow, payments, shipping
│   │   ├── otp/                # Email verification codes
│   │   ├── platform/           # Postgres, logger, middleware, mailer, storage
│   │   ├── procurement/        # Purchase orders & goods receiving
│   │   ├── reports/            # Dashboard KPIs & reports
│   │   ├── storefront/         # Serves the built frontend with server-side SEO tags
│   │   ├── suppliers/          # Supplier directory
│   │   ├── users/              # Staff accounts & roles
│   │   └── whatsapp/           # WhatsApp links & Cloud API sender
│   ├── migrations/             # SQL migrations (000001–000014)
│   └── .env.example            # Backend configuration template
├── frontend/
│   ├── src/
│   │   ├── app/App.tsx         # Routes & providers
│   │   ├── components/         # Shared UI
│   │   ├── features/           # Auth, storefront, cart, orders, admin modules
│   │   ├── layouts/            # Storefront, admin and auth layouts
│   │   ├── seo/                # Page titles, meta tags, structured data
│   │   ├── services/           # Axios instance & API calls
│   │   ├── types/              # TypeScript models
│   │   └── utils/              # Formatters, WhatsApp helper, catalog sync
│   ├── seo/robots.txt          # robots.txt template (site URL filled in at build)
│   └── .env.example            # Frontend configuration template
├── docs/                       # Architecture, workflows and test reports
└── README.md
```

---

## Getting Started

### 1. Prerequisites
- **Go** 1.27+
- **Node.js** 20+ with `npm`
- Access to the team **Neon** database (ask the project owner for the password), **or** a local PostgreSQL such as [Postgres.app](https://postgresapp.com/)

### 2. Configure the backend
```bash
cd backend
cp .env.example .env
```
Then edit `backend/.env`:
- **Neon (default):** the host, user and database are already filled in. Set `DB_PASSWORD`; get it privately from the project owner.
- **Local PostgreSQL:** replace the database block with the commented local one (`DB_HOST=localhost`, `DB_NAME=distribution_management`, `DB_SSLMODE=disable`) and create that database first.
- **Email:** set `SMTP_EMAIL` and `SMTP_PASSWORD` (a Google App Password) for registration and password-reset codes.
- **Production:** change `JWT_SECRET`.

Never commit `backend/.env`; git already ignores it.

### 3. Configure the frontend
```bash
cd frontend
cp .env.example .env
npm install
```

### 4. Run
In one terminal:
```bash
cd backend
go run cmd/api/main.go
```
- API: `http://127.0.0.1:8081/api/v1`, health check at `/api/v1/health`
- Migrations run automatically on startup (or run `go run cmd/migrate/main.go`)

In a second terminal:
```bash
cd frontend
npm run dev
```
- Storefront & admin portal: **http://localhost:5173**

On Windows, use the same commands in PowerShell (`copy` instead of `cp`).

### Working with the shared Neon database
- Everyone sees the same products, orders and customers.
- Starting the server applies any new migration to the shared database straight away, even from an unmerged branch. Only start a branch with a new migration against Neon when the team expects it, or give each developer their own [Neon branch](https://neon.tech/docs/introduction/branching) (only `DB_HOST` changes).
- The database is in `us-east-2`; queries from Sri Lanka take a few hundred milliseconds each, and the full test suite takes several minutes. A local PostgreSQL is much faster for development and tests.

---

## Default Admin Login

| Role | Username | Email | Password |
|---|---|---|---|
| **Super Administrator** | `superadmin` | `admin@imanya.local` | `Admin@123456` |

**Change this password before going live.** Anyone who can read this repository knows it.

---

## Key Features

1. **Storefront (`/`, `/shop`, `/categories`, `/products/:slug`, `/categories/:slug`)**: product browsing, search and filters, quick view, product and category pages, wishlist (stored in the browser), and a cart that enforces minimum order quantities and live stock.
2. **Guest checkout & tracking (`/checkout`, `/order-confirmation/:orderNumber`, `/track-order`)**: order without an account; server-side pricing; tracking by order number and phone, including courier and tracking details once shipped.
3. **Customer portal (`/register`, `/login`, `/forgot-password`, `/profile`, `/orders`, `/membership`)**: email-OTP registration and email change, password reset by emailed code, addresses, profile photo, order history with parcel tracking, automatic loyalty tiers.
4. **Admin (`/admin/*`)**: dashboard, products and time-limited discounts, inventory adjustments and ledger, suppliers, purchase orders and goods receiving, order processing (payment verification, shipping and tracking, Pending → Confirmed → Processing → Shipped → Completed), customers, reports, staff roles and audit log.
5. **SEO**: per-page titles and meta tags, Product/Breadcrumb structured data, `/sitemap.xml`, `robots.txt`, and server-side tags for link previews (see below).

---

## Production: SEO & Link Previews

The Go server can serve the built storefront itself and fill in each page's SEO tags (title, description, preview image, structured data) before sending it. WhatsApp, Facebook and most AI crawlers don't run JavaScript, so without this every shared link previews as the home page.

1. Build the frontend with your public domain:
   ```bash
   cd frontend
   VITE_SITE_URL=https://www.your-domain.lk npm run build
   ```
2. In `backend/.env` set:
   ```
   SITE_URL=https://www.your-domain.lk
   FRONTEND_DIST_DIR=../frontend/dist
   ```
3. Start the backend and point your domain at it. It serves the storefront, `/api`, `/uploads`, `/sitemap.xml` and `/robots.txt` from one port.

Product and category pages get their own tags; missing products and unknown pages return HTTP 404; cart, checkout, account and admin pages are `noindex`. Test a link preview with Facebook's [Sharing Debugger](https://developers.facebook.com/tools/debug/).

If `FRONTEND_DIST_DIR` is not set, the backend serves only the API, and local development with `npm run dev` works as before.

---

## Testing & Build

```bash
# Backend tests (need the database configured in backend/.env)
cd backend
go test -count=1 ./...

# Frontend type-check & production build
cd frontend
npm run build
```

Some backend tests are integration tests: they create their own test data in the configured database and delete it afterwards. Run them against a database that has all migrations applied (start the server once, or run `go run cmd/migrate/main.go`).

---

## Further Documentation

In `docs/`:
- [PROJECT_OVERVIEW.md](docs/PROJECT_OVERVIEW.md) · [PROJECT_ARCHITECTURE.md](docs/PROJECT_ARCHITECTURE.md) · [COMPLETE_SYSTEM_WORKFLOW.md](docs/COMPLETE_SYSTEM_WORKFLOW.md)
- [FINAL_IMPLEMENTATION_STATUS.md](docs/FINAL_IMPLEMENTATION_STATUS.md) · [FUNCTIONAL_TESTING_REPORT.md](docs/FUNCTIONAL_TESTING_REPORT.md) · [END_TO_END_TEST_REPORT.md](docs/END_TO_END_TEST_REPORT.md)
