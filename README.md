<div align="center">

<img src="docs/logo.png" alt="Imanya Fancy Goods logo" width="180" />

# Imanya Fancy Goods

**Import, wholesale and retail distribution platform for a fancy goods business in Pettah, Colombo**

An online storefront for customers and a full back office for staff: catalogue, stock, suppliers, purchase orders, orders, shipping, customers, loyalty and reports.

[![Live site](https://img.shields.io/badge/Live_site-imanya--fancy--goods.vercel.app-2C6291?style=for-the-badge&logo=vercel&logoColor=white)](https://imanya-fancy-goods.vercel.app)

![Go](https://img.shields.io/badge/Go-1.27-00ADD8?logo=go&logoColor=white)
![Gin](https://img.shields.io/badge/Gin-API-0090D1)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Neon-4169E1?logo=postgresql&logoColor=white)
![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-6-646CFF?logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3-06B6D4?logo=tailwindcss&logoColor=white)

[Features](#-features) · [Architecture](#-architecture) · [Getting started](#-getting-started) · [Deployment](#-deployment) · [Testing](#-testing) · [Docs](#-further-documentation)

</div>

---

## ✨ Features

<table>
<tr>
<td width="50%" valign="top">

### 🛍️ Storefront
- Shop, category and product pages with search, filters and quick view
- Cart that enforces minimum order quantities and live stock
- **Guest checkout**: order without an account, prices always calculated on the server
- Order tracking by order number and WhatsApp number, with courier and tracking number once shipped
- Bank transfer payment, confirmed over WhatsApp
- FAQ, Shipping & Delivery and About pages
- **Shop assistant**: an AI chatbot (gpt-oss-120b on Groq, or Claude) that answers questions about products, prices, delivery, payment and order status

</td>
<td width="50%" valign="top">

### 👤 Customer accounts
- Registration with a **6-digit email code**
- **Forgot password** by emailed code
- Saved addresses, profile photo and email change
- Order history with parcel tracking
- Automatic **membership tiers**: Bronze, Silver, Gold, Platinum

</td>
</tr>
<tr>
<td valign="top">

### 🧾 Back office
- Dashboard with sales and order KPIs
- Products, images, time-limited discounts, minimum order quantities
- Stock adjustments with a full movement ledger
- Suppliers, purchase orders and goods receiving
- Order workflow: **Pending → Confirmed → Processing → Shipped → Completed**, payment verification, courier and tracking details
- Customer directory, sales reports, staff accounts and roles, audit log

</td>
<td valign="top">

### 🔍 Search, link previews & AI answers
- Per-page titles, descriptions and canonical URLs
- Structured data: Store, Product, Breadcrumb, CollectionPage, FAQPage, AboutPage
- `/sitemap.xml` generated from the live catalogue, `robots.txt`
- Optional server-side meta tags so WhatsApp and Facebook previews show the shared product
- Private pages (cart, checkout, account, admin) kept out of search results

</td>
</tr>
</table>

### 🔐 Security
- **JWT** sessions and **bcrypt** password hashing
- **Casbin** role-based access for staff routes
- Every staff and admin action is written to an **audit log**
- **Rate limits** on sign-up, password reset, guest checkout and order lookup
- Hashed, expiring, attempt-limited email codes
- Uploaded images are checked by content, not file name, and limited in size
- Database row locks on every stock change, so two orders can't sell the same item

---

## 🏗️ Architecture

```mermaid
flowchart LR
    U["Customers & staff<br/>(browser)"] --> V["Vercel<br/>React storefront & admin"]
    V -- "/api · /uploads · /sitemap.xml" --> R["Render<br/>Go API (Gin)"]
    R --> N[("Neon<br/>PostgreSQL")]
    R --> C["Cloudinary<br/>product & profile images"]
    R --> B["Brevo<br/>email codes"]
    R -. "order links" .-> W["WhatsApp"]
```

| Layer | Technology |
|---|---|
| **Frontend** | React 18, TypeScript, Vite 6, Tailwind CSS, React Router v6 (lazy routes), Axios, Lucide icons |
| **Backend** | Go 1.27 modular monolith: Gin, GORM with `pgx/v5`, Casbin RBAC, JWT, Zap logging with request IDs |
| **Database** | PostgreSQL on Neon, versioned SQL migrations `000001`–`000014` applied on every start |
| **Images** | Cloudinary when `CLOUDINARY_URL` is set, otherwise the local `uploads/` folder |
| **Email** | Brevo HTTPS API when `BREVO_API_KEY` is set, otherwise Gmail SMTP |
| **Messaging** | Prefilled `wa.me` order links, optional WhatsApp Business Cloud API |
| **Shop assistant** | Groq (`openai/gpt-oss-120b`) or the Claude API, chosen with `CHATBOT_PROVIDER`; off until that provider's key is set |
| **Hosting** | Vercel (frontend) and Render (API) |

The backend has one package per business area (`catalog`, `orders`, `inventory`, `procurement` and so on), each split into `model`, `repository`, `service`, `handler` and `dto`.

<details>
<summary><b>📁 Project structure</b></summary>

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
│   │   ├── chatbot/            # Shop assistant: store facts, read-only tools, Groq and Claude backends
│   │   ├── config/             # Environment configuration
│   │   ├── customers/          # Customer profiles, addresses, photos, admin directory
│   │   ├── inventory/          # Stock balances & movement ledger
│   │   ├── loyalty/            # Membership tiers
│   │   ├── orders/             # Checkout, guest orders, status workflow, payments, shipping
│   │   ├── otp/                # Email verification codes
│   │   ├── platform/           # Database, logger, middleware, email, image storage
│   │   ├── procurement/        # Purchase orders & goods receiving
│   │   ├── reports/            # Dashboard KPIs & reports
│   │   ├── storefront/         # Serves the built frontend with server-side SEO tags
│   │   ├── suppliers/          # Supplier directory
│   │   ├── users/              # Staff accounts, roles, own password change
│   │   └── whatsapp/           # WhatsApp links & Cloud API sender
│   ├── migrations/             # SQL migrations (000001–000016)
│   ├── Dockerfile              # Container image for the API
│   └── .env.example            # Backend configuration template
├── frontend/
│   ├── public/                 # Logo and static files
│   ├── seo/robots.txt          # robots.txt template (site URL filled in at build)
│   ├── src/
│   │   ├── app/App.tsx         # Routes & providers
│   │   ├── components/         # Shared UI
│   │   ├── config/store.ts     # Store facts: delivery, contact, free-shipping threshold
│   │   ├── features/           # Storefront, cart, orders, customers, admin modules
│   │   ├── layouts/            # Storefront, admin and auth layouts
│   │   ├── seo/                # Page titles, meta tags, structured data
│   │   ├── services/           # Axios instance & API calls
│   │   └── types/              # TypeScript models
│   ├── vercel.json             # Vercel routing to the API
│   └── .env.example            # Frontend configuration template
├── docs/                       # Architecture, workflows and test reports
├── render.yaml                 # Render blueprint for the API
└── README.md
```

</details>

---

## 🚀 Getting started

### Prerequisites
- **Go** 1.27+
- **Node.js** 20+ with `npm`
- Access to the team **Neon** database (ask the project owner for the password), **or** a local PostgreSQL such as [Postgres.app](https://postgresapp.com/)

### 1. Configure the backend
```bash
cd backend
cp .env.example .env
```
Then edit `backend/.env`:

| Setting | What to do |
|---|---|
| `DB_PASSWORD` | **Neon (default):** host, user and database are already filled in; get the password privately from the project owner. |
| `DB_*` | **Local PostgreSQL:** use the commented local block (`DB_HOST=localhost`, `DB_NAME=distribution_management`, `DB_SSLMODE=disable`) and create that database first. |
| `SMTP_EMAIL`, `SMTP_PASSWORD` | A Gmail address and a Google App Password, for registration and password-reset codes. |
| `JWT_SECRET` | Any long random value. Required (32+ characters) when `SERVER_ENV=production`. |

> [!CAUTION]
> Never commit `.env` files. Git already ignores them.

### 2. Configure the frontend
```bash
cd frontend
cp .env.example .env
npm install
```

### 3. Run
```bash
# Terminal 1: API on http://127.0.0.1:8081/api/v1 (health check: /api/v1/health)
cd backend
go run ./cmd/api

# Terminal 2: storefront & admin on http://localhost:5173
cd frontend
npm run dev
```
Migrations run automatically when the API starts (or run `go run ./cmd/migrate`). On Windows, use the same commands in PowerShell, with `copy` instead of `cp`.

### Initial administrator setup

New and upgraded databases disable the legacy seeded administrator credential during migration. To activate the seeded administrator with a private password, set `BOOTSTRAP_ADMIN_PASSWORD` through your secret manager and run `go run ./cmd/bootstrap-admin` from `backend/` once after deploying the migration. The command accepts only the inactive seeded administrator, requires a strong non-default password, and does not print it. Remove the environment variable immediately afterward. Do not run this command with a shared or production database unless you are intentionally performing the controlled production bootstrap.

### Working with the shared Neon database
- Everyone sees the same products, orders and customers, including the live site.
- Starting the API applies any new migration to that database immediately, even from an unmerged branch. Use a local PostgreSQL or your own [Neon branch](https://neon.tech/docs/introduction/branching) when working on migrations.
- Neon is in `us-east-2`, so it is slow from Sri Lanka (a few seconds per page locally). A local PostgreSQL is much faster for development and tests.

---

## ☁️ Deployment

The live site runs entirely on free plans.

| Service | Role | Configuration |
|---|---|---|
| [**Vercel**](https://vercel.com) | Builds and serves the frontend | Root directory `frontend`, production branch `Developer`, env `VITE_SITE_URL`, `VITE_WHATSAPP_STORE_NUMBER` |
| [**Render**](https://render.com) | Runs the Go API | Root directory `backend`, region Ohio (next to Neon), health check `/api/v1/health`; see [`render.yaml`](render.yaml) |
| [**Neon**](https://neon.tech) | PostgreSQL | Shared database, `DB_SSLMODE=require` |
| [**Cloudinary**](https://cloudinary.com) | Image storage | `CLOUDINARY_URL` |
| [**Brevo**](https://brevo.com) | Email delivery | `BREVO_API_KEY`; the sender (`SMTP_EMAIL`) must be verified in Brevo |

[`frontend/vercel.json`](frontend/vercel.json) forwards `/api`, `/uploads` and `/sitemap.xml` to the Render API, so the browser only ever talks to one domain.

<details>
<summary><b>Render environment variables</b></summary>

| Variable | Value |
|---|---|
| `SERVER_ENV` | `production` |
| `GIN_MODE` | `release` |
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | Neon connection |
| `DB_SSLMODE` | `require` |
| `JWT_SECRET` | Generated random value (32+ characters) |
| `SITE_URL` | Public storefront address, e.g. `https://imanya-fancy-goods.vercel.app` |
| `CORS_ALLOWED_ORIGINS` | Same as `SITE_URL` |
| `CLOUDINARY_URL` | `cloudinary://<api_key>:<api_secret>@<cloud_name>`; the key needs permission to create and delete assets |
| `BREVO_API_KEY` | Brevo API key (`xkeysib-…`) with Transactional email access |
| `SMTP_EMAIL` | Verified sender address |
| `SMTP_FROM_NAME` | `Imanya Fancy Goods` |
| `CHATBOT_PROVIDER` | `groq` or `claude`: which AI answers customers in the shop assistant |
| `GROQ_API_KEY` | Groq API key (`gsk_…`) for the shop assistant |
| `ANTHROPIC_API_KEY` | Claude API key, if `CHATBOT_PROVIDER=claude` |
| `CHATBOT_MODEL` | Optional. Default `openai/gpt-oss-120b` on Groq, `claude-opus-5-5` on Claude |

Render's free plan blocks outgoing SMTP, which is why live email goes through Brevo's HTTPS API. Free instances also sleep after about 15 minutes without traffic; the first request afterwards takes up to a minute.

</details>

<details>
<summary><b>Shop assistant (chatbot)</b></summary>

The help button on the storefront offers an AI shop assistant when the chosen provider's key is set (`CHATBOT_PROVIDER` plus `GROQ_API_KEY` or `ANTHROPIC_API_KEY`). It answers from:

- the store facts in [`backend/internal/chatbot/knowledge.go`](backend/internal/chatbot/knowledge.go) (keep them in step with `frontend/src/config/store.ts` and the FAQ), and
- four read-only tools: product search, categories, membership tiers, and one order's status, which needs both the order number and the WhatsApp number used for it, like the Track Order page.

Products named in an answer are shown under it as cards with photo, price and a link. Customers can switch the chat to Sinhala (සිංහල); the Sinhala shop words the assistant should use are listed in `knowledge.go`.

It cannot place, change or cancel orders, and it never gives bank account numbers. Questions without a confirmed answer (returns, delivery charges under the free-delivery amount, membership benefits and so on) are sent to WhatsApp; move each into the store facts once the shop confirms it. The browser keeps the conversation (last 12 messages); the server keeps nothing and does not log what customers type. Each visitor can send 30 questions per 10 minutes.

Groq's free plan allows 8,000 tokens a minute and 1,000 requests a day for `openai/gpt-oss-120b`. One answer uses about 3,000–7,000 tokens, so the free plan serves only one or two answers a minute across all visitors; customers then see "busy, try again". Groq's paid Developer plan raises these limits.

To try the assistant against the real provider with made-up shop data: `CHATBOT_LIVE_TEST=1 GROQ_API_KEY=… go test ./internal/chatbot -run TestLiveConversation -v` (from `backend/`).

</details>

<details>
<summary><b>Single-server mode with per-product link previews</b></summary>

The Go API can also serve the built storefront itself and write each page's title, description, preview image and structured data into the HTML. WhatsApp, Facebook and most AI crawlers don't run JavaScript, so this is what makes a shared product link preview as that product.

1. Build the frontend with the public domain:
   ```bash
   cd frontend
   VITE_SITE_URL=https://www.your-domain.lk npm run build
   ```
2. Set on the backend:
   ```
   SITE_URL=https://www.your-domain.lk
   FRONTEND_DIST_DIR=../frontend/dist
   ```
3. Point the domain at the backend. It then serves the storefront, `/api`, `/uploads`, `/sitemap.xml` and `/robots.txt` from one port.

Unknown pages and missing products return HTTP 404; cart, checkout, account and admin pages are `noindex`. Check previews with Facebook's [Sharing Debugger](https://developers.facebook.com/tools/debug/).

</details>

### Branches & releases
- Work on a feature branch and open a pull request into **`Developer`**.
- Merging into `Developer` deploys **both** the website (Vercel) and the API (Render), and the API applies new migrations to the live database. Review before merging.
- `main` is updated from `Developer` when a release is complete.

---

## 🧪 Testing

```bash
# Backend: unit tests (PostgreSQL integration tests are opt-in)
cd backend
go test -count=1 ./...
go vet ./...

# Frontend: component tests, type-check, and production build
cd frontend
npm test
npm run build
```

Database-writing integration tests are disabled unless explicitly enabled. They accept only a local PostgreSQL URL whose database name ends in `_test`; never point them at the shared Neon database or production. Create a disposable local database, apply migrations to it, then set the URL and opt-in flag in the current shell:

```powershell
$env:TEST_DATABASE_URL = "postgres://<local-user>:<local-password>@localhost:5432/imanya_test?sslmode=disable"
$env:RUN_POSTGRES_INTEGRATION_TESTS = "1"
go test -p 1 -count=1 ./...
```

Use the corresponding local `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME=imanya_test`, and `DB_SSLMODE` values when running `go run ./cmd/migrate`. Clear both test environment variables after the run. `-p 1` keeps database-writing tests serialized.

---

## 📚 Further documentation

| Document | Contents |
|---|---|
| [ARCHITECTURE.md](docs/ARCHITECTURE.md) | Current architecture and module boundaries |
| [SOLID_PRINCIPLES.md](docs/SOLID_PRINCIPLES.md) | SOLID expectations for changes |
| [CODING_STANDARDS.md](docs/CODING_STANDARDS.md) | Required coding and change checklist |
| [DESIGN_PATTERNS.md](docs/DESIGN_PATTERNS.md) | Appropriate pattern usage and guardrails |
| [SECURITY_ARCHITECTURE.md](docs/SECURITY_ARCHITECTURE.md) | Security development baseline |
| [TESTING_STRATEGY.md](docs/TESTING_STRATEGY.md) | Test layers, commands, and data safety |
| [ARCHITECTURE_COMPLIANCE_REPORT.md](docs/ARCHITECTURE_COMPLIANCE_REPORT.md) | Original audit findings |
| [ARCHITECTURE_REMEDIATION_REPORT.md](docs/ARCHITECTURE_REMEDIATION_REPORT.md) | Current remediation status and validation results |
| [Architecture Decision Records](docs/ARCHITECTURE_DECISION_RECORDS/) | Rationale for significant architecture decisions |
| [PROJECT_OVERVIEW.md](docs/PROJECT_OVERVIEW.md) | Business scope and modules |
| [PROJECT_ARCHITECTURE.md](docs/PROJECT_ARCHITECTURE.md) | Backend and frontend design |
| [COMPLETE_SYSTEM_WORKFLOW.md](docs/COMPLETE_SYSTEM_WORKFLOW.md) | End-to-end business workflows |
| [FINAL_IMPLEMENTATION_STATUS.md](docs/FINAL_IMPLEMENTATION_STATUS.md) | What is built and what remains |
| [FUNCTIONAL_TESTING_REPORT.md](docs/FUNCTIONAL_TESTING_REPORT.md) | Functional test results |
| [END_TO_END_TEST_REPORT.md](docs/END_TO_END_TEST_REPORT.md) | End-to-end test results |

For active development, the new `ARCHITECTURE.md`, standards documents, and compliance report are authoritative. `PROJECT_ARCHITECTURE.md` is a historical implementation overview and may not reflect every current integration.

---

<div align="center">

**Imanya Fancy Goods** · Sea Street / Keyzer Street, Pettah, Colombo 11, Sri Lanka

[Website](https://imanya-fancy-goods.vercel.app) · [WhatsApp](https://wa.me/94766611606) · [Email](mailto:Imanyafancygoods@gmail.com)

</div>
