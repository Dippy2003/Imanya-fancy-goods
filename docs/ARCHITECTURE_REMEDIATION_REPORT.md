# Architecture Remediation Report

**Status date:** 2026-12-09  
**Source audit:** [ARCHITECTURE_COMPLIANCE_REPORT.md](./ARCHITECTURE_COMPLIANCE_REPORT.md)

This report records changes made in response to the audit. It distinguishes verified fixes from partial work and items that remain open; the production deployment and hosted CI workflow were not changed or observed as part of this repository task.

## Executive summary

The three High-priority correctness/security findings have code changes and focused regression tests. The legacy seeded admin is disabled by an append-only migration and can only be reactivated with an operator-supplied password through a dedicated command. Dashboard query failures now fail the request instead of returning misleading metrics, and required migration failures prevent application startup.

Database-writing PostgreSQL tests now require explicit opt-in and a local database name ending in `_test`. The CI workflow provisions a disposable PostgreSQL service, migrates it, and runs integration tests serially. This workflow has not yet run in hosted CI, and PostgreSQL integration tests were not run locally during this task.

Several Medium-priority maintenance items remain open: GORM is still used directly by some business services, oversized services/components have not been decomposed, frontend test coverage is only a starting point, and bearer tokens remain in `localStorage` for compatibility.

## Status by priority

### Priority 1 — High

| Item | Status | Changes and evidence |
|---|---|---|
| Secure the bootstrap administrator | **Implemented in code; production rollout required.** | Migration `000016` deactivates only the seeded administrator row if its password hash still matches the known legacy hash; it preserves the user record. `cmd/bootstrap-admin` requires `BOOTSTRAP_ADMIN_PASSWORD`, rejects the legacy password, hashes the replacement, updates only the inactive seeded identity, and never prints the password. Password validation has unit tests, and a guarded PostgreSQL integration test verifies the seeded account is inactive after migrations. Operators must deploy the migration and deliberately run the bootstrap command with a private secret; no production action is claimed. |
| Propagate dashboard database errors | **Implemented and tested.** | Concurrent aggregate failures are collected and returned; low-stock and weekly-sales query errors also fail the operation. The service returns no partial/zero-shaped response on failure. An in-memory SQLite regression test verifies a missing required table produces an error and nil response. |
| Stop startup on required migration failure | **Implemented and tested.** | Application bootstrap wraps migration errors and aborts before router/server construction; the acquired DB connection is closed on bootstrap failure and normal shutdown. The migration CLI exits unsuccessfully on connection, query, or migration errors. Unit tests verify startup refusal when migrations fail. |

### Priority 2 — Medium

| Item | Status | Changes and evidence |
|---|---|---|
| Reduce direct GORM coupling in business services | **Open.** | No broad repository/transaction abstraction was added. Report and other business services still use GORM directly. Refactor at focused use-case boundaries with characterization tests before changing transaction ownership. |
| Refactor oversized services, handlers, and React components | **Open.** | No large-file decomposition was attempted in this incremental security/correctness change. Preserve behavior with characterization tests before extraction. |
| Improve frontend automated testing | **Partially implemented.** | Added Vitest, jsdom, Testing Library, and two AuthContext tests for the existing localStorage bearer-token format, session restoration, and logout. Checkout, role-boundary, API-error, and broader component coverage remain gaps. |
| Isolate database-writing integration tests | **Guard implemented; local PostgreSQL integration run not performed.** | The shared helper requires `RUN_POSTGRES_INTEGRATION_TESTS=1`, an explicit `TEST_DATABASE_URL`, a loopback host, and a database name ending in `_test`; it does not fall back to normal application DB configuration. Existing database-writing tests use the helper. Unit tests cover rejection of missing opt-in, remote hosts, and non-test database names. CI is configured with an ephemeral PostgreSQL service, applies migrations, and runs `go test -p 1`; hosted CI has not yet executed this workflow. |
| Review token storage and XSS protections | **Partially implemented; storage migration deferred.** | The existing localStorage token contract is preserved and covered by compatibility tests. Startup inline scripts were moved to same-origin files; the frontend and API set a same-origin `script-src` CSP and standard security headers. A repository search during the audit found no `dangerouslySetInnerHTML` or direct `innerHTML` sink in frontend source. This does not eliminate XSS risk; an HttpOnly/SameSite cookie migration still needs a separate CSRF and rollout design. |

### Priority 3 — Low

| Item | Status | Changes and evidence |
|---|---|---|
| Add static analysis, linting, and architecture checks | **Partially implemented.** | CI now runs `go list ./...` (package-cycle check), `go vet ./...`, backend tests, `npm audit`, frontend tests, and the production build. Modified Go files were formatted locally. A dedicated frontend lint/import-cycle tool, repository-wide format gate, and Go vulnerability scanner are not configured. |
| Reconcile architecture documentation | **Implemented.** | `PROJECT_ARCHITECTURE.md` now points contributors to the canonical architecture documentation. Architecture, coding, security, and testing guidance were updated; ADR-0002 records the bootstrap and browser-policy decisions. This report is the current remediation status, while the compliance report remains the original audit snapshot. |

## Security and compatibility notes

- Migration `000016` is append-only and does not delete the seeded account or rewrite prior migrations. Its down migration is intentionally a no-op so rollback cannot restore the public credential.
- The bootstrap command changes only the inactive seeded administrator identified by the migration. It requires a private password of 12–72 bytes and rejects the known legacy password.
- The restrictive script policy depends on the Vercel same-origin `/api` rewrite. The API client uses `/api/v1`, so browser API calls remain same-origin.
- Bearer tokens remain in localStorage. CSP and React's normal text escaping reduce exposure but do not make a script-injection vulnerability harmless.
- The migration/bootstrap command must be run deliberately in the intended environment. This repository change does not assert that a live database has been migrated or that the administrator has been reactivated.

## Validation results

| Check | Result |
|---|---|
| `go list ./...` | **Passed.** |
| `go vet ./...` | **Passed.** |
| `go test -count=1 ./...` with PostgreSQL opt-in variables unset | **Passed.** PostgreSQL-gated integration tests were skipped by design; this is not evidence that the database integration tests pass. |
| `gofmt` on modified Go files | **Passed.** Unmodified legacy files were not reformatted. |
| `npm test` | **Passed:** 1 test file, 2 tests. |
| `npm run build` | **Passed:** TypeScript check and Vite production build. |
| `npm audit` | **Passed:** 0 reported vulnerabilities after updating React Router and Vitest and adding the Testing Library peer dependency. |
| Local production preview | **Passed:** storefront loaded with the expected page title and primary heading. No local API/database was attached to this browser preview. |
| PostgreSQL integration run | **Not run locally.** No dedicated disposable local PostgreSQL test database was provided. |
| Hosted CI workflow | **Not yet run.** The disposable PostgreSQL job is configured but requires a CI execution to verify end to end. |

## Remaining work and recommended order

1. Deploy migration `000016`, confirm the seeded account is inactive if it still had the legacy hash, then run `cmd/bootstrap-admin` with an operator-managed secret and remove that secret.
2. Obtain a successful hosted CI run to verify migrations and all database-writing tests against the ephemeral PostgreSQL service.
3. Add focused repository/transaction boundaries where a service currently owns persistence details; start with one workflow and preserve its existing transaction behavior.
4. Characterize and incrementally split the largest UI and service modules; do not combine this with unrelated behavior changes.
5. Expand frontend tests to checkout, loading/error states, and customer/admin authorization UX; add backend authorization tests for sensitive routes.
6. Design any HttpOnly cookie change separately, including CSRF mitigation, SameSite policy, token renewal, and compatibility rollout.
7. Consider a frontend lint/import-cycle check and a Go dependency vulnerability check after selecting maintainable tooling.
