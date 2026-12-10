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
npm test
npm run build
```

The frontend test command uses Vitest and Testing Library. The build runs TypeScript checking (`tsc`) and Vite production bundling.

The backend has tests across service, handler, repository, middleware, and adapter packages. PostgreSQL integration tests are disabled unless `RUN_POSTGRES_INTEGRATION_TESTS=1` and a `TEST_DATABASE_URL` targeting a local database ending in `_test` are supplied. Database-writing integration runs should use a freshly created disposable database, run migrations against that database only, and use `go test -p 1` to avoid concurrency with other writers.

## CI expectations

- Run backend unit tests and `go vet` on each change.
- CI provisions an ephemeral PostgreSQL service, runs migrations, and executes database integration tests serially with the explicit test-database opt-in.
- Run frontend typecheck/build and component tests.
- Scan frontend dependencies for known vulnerabilities.
- Add end-to-end coverage for high-value workflows and role boundaries.
- Publish failures clearly; do not swallow test or migration errors.

## Test data safety

Use a dedicated local database with least-privilege credentials. The shared test helper rejects remote database hosts and database names without the `_test` suffix, and requires explicit opt-in. Do not bypass these checks or substitute production/shared database credentials. Integration tests must clean up only rows they created; prefer transactional rollback where feasible.
