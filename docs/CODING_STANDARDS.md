# Coding Standards

These are the default engineering rules for all new and modified code in this repository. Preserve existing behavior and API/data compatibility unless a task explicitly authorizes a change.

## General

- Use clear, domain-specific names and small functions with one purpose.
- Follow the formatter and idioms of the language: `gofmt` for Go; consistent TypeScript/TSX formatting and the project's existing style.
- Avoid duplicated business rules, unexplained constants, dead code, unused dependencies, and comments that merely restate code.
- Return actionable errors; do not silently ignore failures or return success-shaped fallback data.
- Do not log passwords, tokens, API keys, personal data, or full request bodies. Include useful request/correlation context where safe.
- Never commit credentials, private customer data, or environment files.

## Go

- Keep packages cohesive and avoid cycles. Export only APIs required by other packages.
- Accept `context.Context` on request-scoped operations and pass it to database/external calls.
- Wrap errors with operation context (`fmt.Errorf("...: %w", err)`) while preserving the original cause.
- Validate inputs at the transport edge and enforce business invariants in services/domain logic.
- Use typed request/response DTOs; do not expose persistence models as HTTP contracts.
- Use transactions for multi-step changes that must succeed or fail together. Make transaction ownership explicit.
- Prefer small consumer-owned interfaces. Inject collaborators through constructors.
- Avoid `interface{}`/`any` where a concrete or generic type is practical.

## React and TypeScript

- Keep strict TypeScript enabled and avoid `any`; if unavoidable at an untyped boundary, isolate it and explain why.
- Keep route pages focused on composition. Move reusable stateful workflows into hooks and API operations into `services/`.
- Use semantic HTML, labels, keyboard behavior, accessible names, and visible focus states.
- Model loading, empty, error, and success states explicitly for user-facing asynchronous operations.
- Keep server-authoritative rules (prices, inventory, role authorization) out of client-only checks.
- Avoid duplicating API URLs, response parsing, and shared business calculations.
- Keep customer and admin presentation separated where their permissions or workflows differ.

## Database and API

- Use explicit constraints, foreign keys, and indexes supported by query patterns.
- Add a new migration for schema changes; assess existing data, lock/runtime impact, backfill, and rollback before deployment.
- Do not mutate historical migration files after they may have been applied to a shared environment.
- Keep `/api/v1` contracts backward compatible; document intentional changes and test both validation and authorization.

## Pull request/change checklist

- [ ] Owning feature, layer, and dependencies are clear.
- [ ] Reusable helpers/components/services are reused where appropriate.
- [ ] Inputs, permissions, errors, and sensitive data are handled safely.
- [ ] Tests cover business rules, failure paths, and security boundaries.
- [ ] `go test ./...`, `go vet ./...`, `npm test`, and `npm run build` pass when applicable.
- [ ] Go files are `gofmt`-formatted; frontend dependencies pass `npm audit`.
- [ ] PostgreSQL integration tests use only an opt-in, local disposable `*_test` database.
- [ ] No unrelated files, secrets, or generated artifacts were introduced.
- [ ] Relevant architecture/security/testing docs and ADRs are updated.

Tooling currently differs by stack; see [TESTING_STRATEGY.md](./TESTING_STRATEGY.md) for available checks and gaps.
