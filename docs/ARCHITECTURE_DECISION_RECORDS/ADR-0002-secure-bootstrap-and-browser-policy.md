# ADR-0002: Disable the public administrator seed and enforce a browser policy

- **Status:** Accepted
- **Date:** 2026-12-09

## Context

The original seed migration created an active administrator with a published password. Deployed databases may already contain that account, and the migration runner reapplies migration scripts during startup. The frontend also had inline startup scripts, preventing a restrictive same-origin script policy.

## Decision

- Add an append-only migration that disables the seeded account only while it still has the known seed password hash.
- Require a one-time CLI bootstrap with a privately supplied password to reactivate that seeded account. The command rejects the legacy password and does not print the supplied password.
- Fail application bootstrap if a required migration fails and close the acquired database connection.
- Move the frontend's inline startup scripts and splash styles into same-origin static files. Deploy a restrictive same-origin `script-src` policy and standard security headers.
- Keep bearer-token storage in localStorage for API compatibility; plan any HttpOnly cookie change as a separate session/CSRF migration.

## Consequences

- Existing seed credentials are no longer valid for login after migration `000016`.
- Operators must run the one-time bootstrap command to activate the administrator and must remove the bootstrap secret immediately afterward.
- The migration is intentionally irreversible: rolling it back must not restore a publicly known credential.
- Inline styles remain allowed because existing React views use dynamic style attributes; script execution remains same-origin only.
- LocalStorage tokens remain readable to injected same-origin scripts; the policy reduces but does not eliminate the impact of XSS.

## Alternatives considered

- **Require an administrator to change the password after login:** Rejected because the published password remains usable until that login and rotation occur.
- **Delete the seeded account:** Rejected because it risks lockout and destroys existing identity data.
- **Switch to HttpOnly cookies in this change:** Rejected because it requires CSRF protection and a compatible client/API session rollout.
