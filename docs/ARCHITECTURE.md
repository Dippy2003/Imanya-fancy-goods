# Architecture

This document is the current architectural reference for Imanya Fancy Goods. It describes the intended boundaries and the observed implementation. The compliance report preserves the original audit snapshot; the remediation report tracks current implementation status.

## System shape

The application is a **modular monolith**: one Go API and one React SPA, organized around business capabilities. Keep this deployment model unless a documented ADR demonstrates a concrete need to change it.

```text
Browser
  React feature/page -> shared UI and hooks -> frontend service/API client
  HTTP /api/v1
  Go router -> middleware -> domain handler -> domain service -> repository -> PostgreSQL
                                             \-> ports for email, storage, messaging, AI
```

External integrations currently include email (Brevo or SMTP), image storage (Cloudinary or local disk), WhatsApp, and optional AI providers. Configuration and adapter selection belong at the application boundary, not in domain rules. The one-time administrator bootstrap command is `backend/cmd/bootstrap-admin`; the legacy seeded administrator is deactivated by migration `000016`.

## Backend boundaries

`backend/internal/` is organized by business area (for example `catalog`, `orders`, `customers`, `inventory`, `procurement`, and `loyalty`). `platform/` contains reusable infrastructure. `app/` is the composition root and HTTP router.

Target dependency direction:

1. **Domain/model**: entities, invariants, and value concepts; no Gin, GORM, network, or environment dependencies.
2. **Application/service**: use cases and business workflows; depend on small ports/interfaces for persistence and integrations.
3. **Adapters**: repositories, HTTP handlers, and external-service implementations translate between infrastructure and application contracts.
4. **Composition root**: `internal/app` constructs concrete adapters and injects them.

Within an HTTP request, use `Handler -> Service -> Repository -> Database`. Handlers bind and validate transport data, call a use case, and map results/errors to HTTP responses. Services own business rules and orchestration. Repositories own persistence queries. Public responses use DTOs rather than database records.

Keep cross-domain calls explicit and directed toward a service contract. Avoid importing another domain's repository or model from a handler. Use `context.Context` for request-scoped work, and keep transaction ownership clear: the use case coordinates a transaction through a narrow unit-of-work/transaction boundary rather than exposing ORM handles throughout the domain.

## Frontend boundaries

The frontend is a feature-oriented React + TypeScript SPA:

- `app/`: route composition and top-level providers.
- `features/<area>/`: route pages, feature-specific components, state, and types.
- `components/ui/` and `components/shared/`: reusable presentation and navigation.
- `layouts/`: storefront, admin, and authentication shells.
- `services/`: API client and endpoint adapters.
- `hooks/`, `types/`, `utils/`, `config/`, and `seo/`: shared supporting code.

Pages compose feature components. Components render and emit user intent; hooks/services own reusable stateful or request workflows. API access goes through the shared client and typed endpoint functions. Keep customer and staff permissions enforced by the backend; frontend route guards are a UX boundary, not an authorization boundary.
The API and Vercel deployments emit a same-origin script Content Security Policy and standard browser security headers. Dynamic style attributes remain permitted for existing UI presentation; do not broaden script sources without reviewing the XSS impact.

## API and data contracts

- Keep public routes versioned under `/api/v1`.
- Define request/response DTOs per feature and preserve compatibility unless an explicitly versioned breaking change is approved.
- Validate inputs at the API boundary and enforce business invariants in the service/domain layer.
- Keep prices, stock, order state, and permissions server-authoritative.
- Migrations are append-only for deployed environments, reviewed for data safety, and paired with a rollback or recovery plan. Do not remove or rewrite production data as part of routine schema evolution.
- A required migration failure aborts application bootstrap; the database connection is closed rather than starting with a potentially incompatible schema.
- Use database constraints and indexes to enforce invariants and support measured query patterns.

## Dependency injection and module ownership

The current application wires implementations in `backend/internal/app/app.go`. Continue using explicit constructors and constructor injection. Add abstractions at genuine seams (database, email, storage, AI provider, clock, transaction boundary); do not introduce a container or interfaces that only mirror a single method without improving isolation or testing.

Each feature owns its business rules and DTOs. Shared platform packages must not import feature packages. Cross-feature orchestration belongs in a service/use case with the required contracts explicitly injected.

## Change workflow

For each change:

1. Identify owning feature/domain and the layer being changed.
2. Check existing service, endpoint, component, and platform abstractions before adding another.
3. Define API/data compatibility and authorization requirements.
4. Add focused tests for new rules and failure paths.
5. Run `go test ./...`, `go vet ./...`, `npm test`, and `npm run build` as applicable. PostgreSQL integration tests are opt-in and accept only a local `*_test` database URL.
6. Update this document and/or an ADR when an architectural boundary or trade-off changes.

See [CODING_STANDARDS.md](./CODING_STANDARDS.md), [SECURITY_ARCHITECTURE.md](./SECURITY_ARCHITECTURE.md), [TESTING_STRATEGY.md](./TESTING_STRATEGY.md), [ARCHITECTURE_COMPLIANCE_REPORT.md](./ARCHITECTURE_COMPLIANCE_REPORT.md), and [ARCHITECTURE_REMEDIATION_REPORT.md](./ARCHITECTURE_REMEDIATION_REPORT.md).
