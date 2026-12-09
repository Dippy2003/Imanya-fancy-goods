# Testing Strategy

Tests protect business invariants and module contracts. Favor deterministic tests that fail for a meaningful behavior regression rather than implementation details.

## Test layers

1. **Unit/domain tests**: validation, state transitions, price/stock calculations, membership rules, and error mapping.
2. **Service tests**: use-case orchestration with focused fakes for repositories and external ports; assert transaction and side-effect behavior.
3. **Repository/integration tests**: SQL constraints, filters, locking, pagination, and migrations against a disposable PostgreSQL database where behavior is PostgreSQL-specific.
4. **API tests**: route binding, status/DTO shape, authentication, role checks, ownership, and rate limiting using `httptest`.
5. **Frontend component tests**: accessible interactions, async loading/error/empty/success states, and permission-gated rendering.
6. **End-to-end tests**: critical customer purchase and staff order/inventory workflows against an isolated test environment.

## Rules

- Add a focused regression test with every behavior fix where practical.
- Test boundary and failure cases, not only happy paths. Money, inventory, auth, and order transitions need explicit invariant tests.
- Use fakes for external providers; live-provider tests must be opt-in, clearly named, and never run with production credentials/data.
- Integration tests must create isolated data, clean up safely, and never target a shared or production database.
- Keep tests deterministic: control clocks, IDs, network, and random input when those affect assertions.
- Test route authorization for both allow and deny cases.
- Do not use mocked success results to hide service errors or transaction rollback behavior.

## Current commands and observed coverage

From `backend/`:

```powershell
go test -count=1 ./...
go vet ./...
```

From `frontend/`:

```powershell
npm run build
```

The frontend build runs TypeScript checking (`tsc`) and Vite production bundling. At the time of this audit, `frontend/package.json` has no test, lint, or typecheck-only script and no frontend `*.test.*`/`*.spec.*` files were found. Add a test runner only with a focused feature requiring it and agree on the minimal setup first.

The backend has tests across service, handler, repository, middleware, and adapter packages. Some integration-oriented tests need a disposable database; keep those separate from fast unit tests when adding CI.

## CI expectations

- Run backend unit tests and `go vet` on each change.
- Run PostgreSQL integration tests against an isolated service in CI.
- Run frontend typecheck/build and component tests.
- Add end-to-end coverage for high-value workflows and role boundaries.
- Publish failures clearly; do not swallow test or migration errors.

## Test data safety

Use a dedicated database/schema with least-privilege credentials. Add a safety guard so destructive cleanup cannot run against production or an unrecognized shared database.
