# UI / UX Issues Report

Verified via live browser inspection on `http://localhost:5173` (`1280x800` desktop & `375x812` mobile).

---

## 1. Navigation, Blank Page & Auth Rendering Fixes (2026-11-26)

### Root Causes Identified
1. **Missing Cancel Buttons**: `LoginPage.tsx` and `RegisterPage.tsx` lacked explicit `type="button"` Cancel controls to return cleanly to `/` (Storefront) or `/login`.
2. **No React ErrorBoundary**: Uncaught runtime or lazy-chunk errors crashed the entire React tree to a blank white screen (`App.tsx`).
3. **Unsafe `localStorage` `JSON.parse`**: `AuthContext.tsx` called `JSON.parse` without `try/catch` on `user` and `customerProfile`, causing a blank screen on page load/refresh if storage held malformed data.
4. **Stale Auth State on `401`**: `api.ts` cleared `localStorage` on HTTP 401 without notifying React `AuthContext` state (and triggered hard `window.location.href` reloads on `/admin`), while `isAuthenticated` checked `!!token` even when `user` was null.
5. **Missing 404 Page & Full-Page Reload Link**: `App.tsx` silently redirected unknown URLs (`*`) to `/` instead of rendering a 404 page; `ProtectedRoute.tsx` used `<a href>` instead of React Router `<Link>`; SPA route transitions retained previous scroll positions; `LoginPage.tsx` used `<h3>` instead of `<h1>`.

### Files Created & Modified
- Created [ErrorBoundary.tsx](file:///c:/Users/Heshan%20-%20Work/Desktop/New%20project/frontend/src/components/ui/ErrorBoundary.tsx)
- Created [NotFoundPage.tsx](file:///c:/Users/Heshan%20-%20Work/Desktop/New%20project/frontend/src/components/ui/NotFoundPage.tsx)
- Modified [App.tsx](file:///c:/Users/Heshan%20-%20Work/Desktop/New%20project/frontend/src/app/App.tsx): Wrapped app in `ErrorBoundary`, added `ScrollToTop` on route changes, and wired `*` route to `NotFoundPage`.
- Modified [LoginPage.tsx](file:///c:/Users/Heshan%20-%20Work/Desktop/New%20project/frontend/src/features/auth/LoginPage.tsx): Added `type="button"` **Cancel** button (`navigate('/')`), auto-redirect for already-authenticated users, and `<h1>` heading.
- Modified [RegisterPage.tsx](file:///c:/Users/Heshan%20-%20Work/Desktop/New%20project/frontend/src/features/auth/RegisterPage.tsx): Added `type="button"` **Cancel** button (`navigate('/login')`).
- Modified [AuthContext.tsx](file:///c:/Users/Heshan%20-%20Work/Desktop/New%20project/frontend/src/features/auth/AuthContext.tsx) & [api.ts](file:///c:/Users/Heshan%20-%20Work/Desktop/New%20project/frontend/src/services/api.ts): Added `safeParseStorage`, `Boolean(token && user)` check, and `auth:expired` event synchronization.
- Modified [ProtectedRoute.tsx](file:///c:/Users/Heshan%20-%20Work/Desktop/New%20project/frontend/src/features/auth/ProtectedRoute.tsx): Replaced `<a href>` with React Router `<Link>`.

### Verification Results
- **Frontend Production Build (`npm run build`)**: Passed (`tsc && vite build`, 0 errors, `10.54s`).
- **Backend Tests (`go test -count=1 ./...`)**: Passed across all 14 tested packages (`exit code 0`).
- **Live Browser Navigation Verification (`http://localhost:5173`, 0 console errors)**:
  - `/login` → **Cancel** → `/` (Storefront rendered).
  - `/login` → **Create Customer Account** → `/register` → **Cancel** → `/login`.
  - `/this-page-does-not-exist` → **Error 404 / Page Not Found** rendered.
  - `/admin/dashboard` (logged out) → redirected to `/login`.
  - Admin sign-in → `/admin/dashboard` → browser reload → `/admin/dashboard` still rendered → **Sign Out** → `/login`.
  - Direct URL reload & browser Back/Forward navigation on `/shop` and `/track-order` verified.

---

## 2. Earlier UI / UX Findings

| # | Severity | Page / Component | Issue Description | Status |
|---|---|---|---|---|
| 1 | **Low** | `frontend/src/components/shared/Navbar.tsx` | At `375px` mobile width, the `Sign In` header link wrapped onto two lines (`Sign` / `In`). | **FIXED** (`whitespace-nowrap shrink-0` added). |
| 2 | **Low** | `frontend/src/components/shared/WhatsAppWidget.tsx` + Storefront Footer | On `/shop` when scrolled to the bottom, the fixed bottom-right `WhatsApp Help` floating button overlaps the bottom-right footer text (`Enterprise PostgreSQL 18.7 Transactional Architecture`). | **FIXED** (`pb-20 sm:pb-5` & `sm:pr-48` added to footer copyright bar). |
| 3 | **Low** | `frontend/src/app/App.tsx` | SPA route navigation via navbar links preserved the previous page's scroll offset instead of scrolling to top. | **FIXED** (`ScrollToTop` added in `App.tsx`). |
| 4 | **Low** | `LoginPage.tsx`, `RegisterPage.tsx` | Primary headings used `<h3>` without an `<h1>` element. | **FIXED** (updated both `LoginPage.tsx` and `RegisterPage.tsx` to `<h1>`). |
