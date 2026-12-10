# Architecture Compliance Report

**Scope:** Repository-level review of the Go backend, React/TypeScript frontend, database migrations, test/tooling manifests, and existing architecture documentation. The repository inventory and representative high-impact modules were inspected. This is a static architecture review, not a penetration test or exhaustive line-by-line review of every feature.

> **Status:** This document preserves the original audit snapshot. For implementation status, current test results, and remaining work, see [ARCHITECTURE_REMEDIATION_REPORT.md](./ARCHITECTURE_REMEDIATION_REPORT.md).

**Overall assessment:** The application has a sound starting shape: a Go modular monolith, domain-oriented packages, a feature-based React frontend, explicit constructors, versioned HTTP routes, DTOs, middleware, and database migrations. The main gaps are inconsistent enforcement of layer boundaries, a few silent-failure paths, oversized modules, and limited frontend automated testing.

## Severity summary

| Severity | Count | Interpretation |
|---|---:|---|
| Critical | 0 confirmed | No critical issue was verified in this architecture-level pass. |
| High | 3 | Address before relying on the affected production workflow or deployment control. |
| Medium | 6 | Schedule incremental improvements and add enforcement/tests. |
| Low | 2 | Improve documentation/tooling and quantify before undertaking larger work. |

## Current architecture assessment

- **Backend:** Modular monolith under `backend/internal/`, organized into domain areas and `platform/`; Gin routes and middleware are configured in `internal/app/router.go`. Constructors and explicit wiring in `internal/app/app.go` provide a composition root.
- **Frontend:** React + TypeScript SPA with feature folders, shared components, layouts, contexts, a centralized Axios client, and route-level lazy loading in `frontend/src/app/App.tsx`.
- **API/data:** HTTP routes are under `/api/v1`; request/response DTOs and SQL migrations are present. PostgreSQL/GORM is the persistence layer.
- **Testing:** 34 Go test files are present. The frontend package has a production build/type-check script but no test/lint script, and no frontend test/spec files were found.
- **Documentation:** `docs/PROJECT_ARCHITECTURE.md` predates current provider and module details; the new `ARCHITECTURE.md` is the canonical reference going forward.

**Validation performed for this audit:** `go list ./...` completed successfully, confirming the Go package graph has no package cycle. `go test -count=1 ./...` failed in `TestReportsCountOrdersByStatus` (expected an increase of 4 orders, observed 5); the remaining reported packages passed. `npm run build` completed successfully, including TypeScript checking and the Vite production build.

## Findings

### High

1. **Public bootstrap administrator credential can remain valid after initialization.** The seed migration documents the known password `Admin@123456` for `superadmin` ([000002_seed_initial_data.up.sql](../backend/migrations/000002_seed_initial_data.up.sql:15)); the README also publishes it and advises changing it ([README.md](../README.md:216)). If a production database is initialized and that credential is not rotated, the account is guessable. Add a production-safe one-time bootstrap/mandatory rotation control and verify deployment process; do not merely rely on documentation.

2. **Dashboard metric queries discard database errors and may return misleading successful zeros/partial data.** `GetDashboardMetrics` ignores errors in concurrent aggregates and subsequent low-stock/sales queries ([report_service.go](../backend/internal/reports/service/report_service.go:51), [report_service.go](../backend/internal/reports/service/report_service.go:170)). The handler returns the service result as a successful response when the service returns nil error ([report_handler.go](../backend/internal/reports/handler/report_handler.go:17)). Propagate query errors with context or explicitly mark optional sections unavailable; do not turn operational failures into valid-looking metrics.

3. **Migration failure is logged but does not stop application startup.** `Bootstrap` warns on `RunMigrations` failure and continues wiring the server ([app.go](../backend/internal/app/app.go:99)). This can start an app whose code expects schema changes that did not apply. Fail startup on required migration failure, and keep migration execution/release sequencing explicit.

### Medium

4. **Business services depend directly on GORM and own transactions in multiple domains.** Examples include order, inventory, catalog, procurement, customer, authentication, and reports. The order service receives `*gorm.DB` and uses it directly for transaction orchestration ([order_service.go](../backend/internal/orders/service/order_service.go:58)); reports run table queries from the service ([report_service.go](../backend/internal/reports/service/report_service.go:19)). This couples use cases to persistence and makes unit isolation harder. Incrementally introduce narrow transaction/repository ports when touching these workflows; preserve transaction semantics.

5. **An HTTP handler depends on a repository-owned filter type.** `OrderHandler` imports the orders repository and constructs `repository.OrderFilter` from query parameters ([order_handler.go](../backend/internal/orders/handler/order_handler.go:281)). Move transport filtering into a handler/service-owned query contract or map from an HTTP DTO at the service boundary.

6. **Large files concentrate multiple responsibilities and raise change risk.** Inventory by line count identified `CustomerProfileSection.tsx` (1,857 lines), `DashboardPage.tsx` (1,198), `SettingsPage.tsx` (986), and `order_service.go` (867). Split incrementally along independently changing workflows/state; add characterization tests before extraction.

7. **Frontend has no automated component/API test suite or lint script.** `frontend/package.json` only defines dev/build/preview scripts, and no frontend test/spec files were found. TypeScript strict mode is enabled, but unused-local and unused-parameter checks are disabled in `tsconfig.json`. Add focused test coverage and quality checks gradually, beginning with auth/checkout/role-sensitive UI and async error states.

8. **Token persistence in localStorage increases the impact of a frontend XSS.** The shared API client reads the bearer token from localStorage ([api.ts](../frontend/src/services/api.ts:18)) and `AuthContext` persists it after login ([AuthContext.tsx](../frontend/src/features/auth/AuthContext.tsx:58)). This is not a standalone exploit finding, but it should inform the XSS/CSP posture and a future session design review. Do not switch to cookies without handling CSRF, SameSite, and rollout compatibility.

9. **A PostgreSQL report integration test is not isolated or guarded against a production database.** `TestReportsCountOrdersByStatus` loads the normal application configuration, writes test categories, products, orders, and order items, then cleans up those rows ([report_service_test.go](../backend/internal/reports/service/report_service_test.go:28)). It runs as part of the default Go test suite and has no explicit disposable-database check or opt-in gate. It also compares before/after totals, so unrelated concurrent orders can make the assertion fail; this audit run observed a delta of 5 where the test expected 4. Require a dedicated disposable test database and a clear opt-in/safety guard before running database-writing integration tests.

### Low

10. **No static architecture/copy-paste enforcement is configured.** The Go compiler and package layout provide some structural guarantees, but there is no recorded frontend import-cycle/lint rule or duplication metric. No confirmed circular dependency was observed in the inspected code; Go package cycles would fail compilation. Add lightweight enforcement only where it catches a demonstrated class of regressions.

11. **Existing architecture documentation is stale and can mislead contributors.** `docs/PROJECT_ARCHITECTURE.md` describes an earlier set of integrations and modules. This report and `docs/ARCHITECTURE.md` establish the current source of truth; retain the older document as a historical map only, or reconcile it when the architecture docs are next updated.

## SOLID assessment

| Principle | Assessment |
|---|---|
| **SRP** | Partially met. Domain folders and many focused handlers exist, but the large UI files and order workflow service indicate multiple change responsibilities are concentrated. |
| **OCP** | Partially met. Email/storage/provider choices use adapter-style composition, but provider and cross-feature decisions should remain at the composition boundary. Avoid adding repeated conditionals in business logic. |
| **LSP** | Not fully assessed. Existing repository/service interfaces are useful seams, but a full contract audit across all implementations and fakes has not been performed. Add contract/failure tests at high-risk seams. |
| **ISP** | Mixed. Many interfaces are domain-specific; some service methods expose GORM transaction handles and order service contracts expose repository-owned types, broadening dependencies unnecessarily. |
| **DIP** | Partially met. Constructor injection and a composition root exist, but multiple application services still depend directly on GORM and platform adapters. Refactor incrementally at transaction/provider boundaries. |

## Duplication, coupling, and dependency cycles

- **Duplication:** No quantified clone/duplication scan is configured; this review does not assert a measured duplicated-code percentage. The actionable evidence is dependency coupling and large modules, not a claim that the same business rule has been duplicated.
- **Coupling:** Direct GORM use in application services and repository filter leakage into a handler are confirmed. Cross-domain service calls exist and should remain through service contracts rather than repositories.
- **Circular dependencies:** No Go package cycles were observed; Go package compilation rejects such cycles. A frontend import-cycle analyzer is not configured, so frontend cycle absence is not asserted as formally verified.

## Security and data architecture

- Production config rejects a missing/default/short JWT signing secret ([config.go](../backend/internal/config/config.go:169)), which is a positive control.
- The known seeded administrator credential and lack of an enforced rotation control require attention (High finding 1).
- Bearer tokens are persisted in localStorage (Medium finding 8); preserve a strong XSS prevention posture and review session architecture.
- Authentication and role middleware are present, including separate customer routes and Casbin-protected admin routes. This pass did not exercise every endpoint's authorization policy; add automated positive and negative policy tests.
- Foreign keys, indexes, constraints, and migrations are present. Production migration safety depends on failure handling and release sequencing (High finding 3).

## Prioritized incremental roadmap

### P0 — Deployment/security and correctness

1. Ensure production bootstrap credentials are rotated/disabled before public traffic; add an enforceable one-time bootstrap or mandatory-rotation mechanism.
2. Make migration failure fatal at startup or move migrations to a controlled deploy step that blocks release on failure.
3. Propagate dashboard query failures; add tests proving failures are surfaced instead of represented as zero.

### P1 — Boundaries and behavior tests

4. Define transaction ownership and small ports for order/inventory/procurement workflows as they are next modified; avoid changing business behavior in a broad rewrite.
5. Move repository-specific query structs out of HTTP handlers.
6. Add a minimal frontend test setup and critical workflow/auth UI tests; add `go vet ./...` and backend tests to CI.
7. Isolate and guard database-writing integration tests so they cannot run against shared or production data by default.

### P2 — Maintainability and guardrails

8. Split the largest files by independently testable workflows, starting with tests/characterization of existing behavior.
9. Add documented lint, import-cycle, dependency vulnerability, and secret-scanning checks where maintainers can act on their results.
10. Reconcile or mark older architecture documentation as superseded and maintain ADRs for meaningful architectural choices.

## Audit limitations

This is a repository architecture review using source inspection, repository inventory, and configuration/test discovery. It does not include dynamic security testing, a full endpoint-by-endpoint authorization matrix, production configuration inspection, dependency CVE scanning, query-plan analysis, or a whole-repository clone detector. Findings should be validated during the corresponding P0/P1 implementation work.
