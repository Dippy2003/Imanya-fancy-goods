# Security Architecture

Security is layered: validate at boundaries, authorize at the server, keep secrets server-side, minimize stored/exposed data, and test negative cases. This document sets the baseline; it is not a penetration-test report.

## Identity and authorization

- Authenticate requests using the configured JWT mechanism and validate signature, algorithm, and expiry.
- Apply authorization to every protected API route. Use exact role checks or policy-based RBAC intentionally; never rely on hidden frontend controls.
- Enforce resource ownership in the backend for customer and guest order/profile data.
- Use least privilege for staff roles and service/database credentials.
- Add authorization tests for unauthenticated, wrong-role, and wrong-owner cases for sensitive routes.

## Input, output, and web protections

- Bind into typed DTOs; validate lengths, formats, enums, ranges, and cross-field business rules.
- Use parameterized database operations. Escape/encode data at the output context; do not treat stored or AI-generated content as trusted HTML.
- Configure CORS to explicit deployment origins. The API and Vercel frontend set a restrictive Content Security Policy, frame, referrer, MIME-sniffing, and permissions headers. Script execution is limited to same-origin files; inline styles remain allowed for dynamic presentation and should not be broadened without review.
- React escapes rendered text by default. Avoid raw HTML sinks such as `dangerouslySetInnerHTML`; audit new rendering/integration code for equivalent sinks.
- Rate-limit authentication, OTP, order lookup, uploads, and cost-incurring external integrations.
- Set request/body/time limits and handle cancellation for all external calls.

## Secrets and sessions

- Keep DB credentials, JWT signing keys, SMTP/Brevo credentials, Cloudinary secrets, WhatsApp tokens, and AI-provider keys in backend environment/secret storage only.
- Fail startup in production when required secrets are absent, weak, or known defaults. Do not log raw configuration.
- Rotate credentials if exposed and use separate least-privilege credentials per environment.
- The frontend currently stores the bearer token in `localStorage` through `services/api.ts` and `features/auth/AuthContext.tsx`. This is a known XSS-impact trade-off; keep output encoding/CSP and dependency hygiene strong, and assess an HttpOnly Secure SameSite cookie design before changing session architecture.
- Preserve the current localStorage contract until a separately planned server/client session migration handles CSRF, SameSite, token renewal, and rollout compatibility. CSP and response headers reduce exposure but do not make script injection harmless.

## Data, uploads, and audit

- Keep password hashing adaptive and use constant-time comparisons for secret verifiers where applicable.
- Use expiring, attempt-limited, hashed OTP/reset verifiers; do not reveal whether an account exists in public flows.
- Validate uploaded files by content and size, generate safe storage names, and prevent executable content from being served.
- Keep sensitive customer data out of logs and minimize public DTO fields.
- Audit privileged mutations with actor, target, action, timestamp, and safe metadata; audit records themselves require access control and retention rules.
- Use constraints and transactions to protect stock, pricing, payments, and order invariants.

## AI and external providers

- Keep provider keys server-side; treat user messages and model outputs as untrusted.
- Expose only narrowly scoped tools and independently authorize each operation. Read-only tools should remain read-only.
- Apply per-visitor/account limits, provider timeouts, cost limits, and safe error responses.
- Avoid sending unnecessary personal or order data to providers; disclose retention behavior.

## Release controls

- Review dependency updates and scan for known vulnerabilities and committed secrets.
- The legacy seeded administrator is disabled by migration `000016`. Activate it only through the one-time `cmd/bootstrap-admin` command with a privately supplied password; remove that secret after use.
- Review CORS, TLS, database privilege, backups, audit retention, rate limits, and secret rotation before each production release.
- Report suspected exposures promptly; revoke/rotate affected credentials before investigating history.

The original security findings are preserved in [ARCHITECTURE_COMPLIANCE_REPORT.md](./ARCHITECTURE_COMPLIANCE_REPORT.md); their current remediation status is tracked in [ARCHITECTURE_REMEDIATION_REPORT.md](./ARCHITECTURE_REMEDIATION_REPORT.md).
