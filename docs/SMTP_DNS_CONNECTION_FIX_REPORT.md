# Gmail SMTP DNS Resolution & Connection Fix Report

**Project:** Imanya Fancy Goods (Go + Gin Backend)  
**Target Error:** `failed to connect to SMTP server (smtp.gmail.com:587): dial tcp: lookup smtp.gmail.com: no such host`

---

## 1. Root Cause Analysis

1. **Environment / Sandbox Network Isolation (Primary Cause of DNS Failure):**
   - `Resolve-DnsName smtp.gmail.com` inside the restricted terminal sandbox returned `Access is denied` (`WARNING: Name resolution of smtp.gmail.com failed`), confirming that outbound DNS and TCP access were blocked in that execution context when `bin/api.exe` was started.
   - Running the exact same DNS and port checks on the host Windows environment succeeded immediately, confirming the local Windows network stack and ISP/router DNS can resolve `smtp.gmail.com`.

2. **Code-Level Resilience:**
   - `backend/internal/config/config.go` and `backend/internal/app/app.go` already load `backend/.env` cleanly (`SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=587`, `SMTP_FROM_NAME=Imanya Fancy Goods`), validate SMTP configuration on startup, and log masked diagnostics without exposing `SMTP_PASSWORD` or OTP codes.
   - `backend/internal/platform/email/mailer.go` previously performed a single dial attempt without bounded retries for transient DNS or network timeouts.

3. **Live SMTP Authentication Mismatch & Resolution:**
   - Once `bin/api.exe` was restarted on the host Windows network (with DNS/outbound access enabled), `smtp.gmail.com:587` resolved, connected, and completed `STARTTLS` successfully.
   - Initially, live `POST /api/v1/auth/customer/register/initiate` returned `SMTP authentication failed` because `backend/.env` had `SMTP_EMAIL=heshankanishka831@gmail.com` with `SMTP_PASSWORD=` empty, while root `.env` had `SMTP_EMAIL=Imanyafancygoods@gmail.com` with its 19-char App Password (`loadEnvFiles()` prioritizes non-empty keys from `backend/.env` first).
   - Updating `SMTP_EMAIL=Imanyafancygoods@gmail.com` in `backend/.env` and restarting `bin/api.exe` aligned the sender email with the App Password, and **live Gmail SMTP OTP delivery succeeded**.

---

## 2. Files Changed

| File | Change Summary |
| :--- | :--- |
| `backend/internal/platform/email/mailer.go` | Added `dialSMTPWithRetry` (`maxSMTPDialAttempts = 3` with context-aware `400ms`/`800ms` backoff), `isTransientDialError` (for temporary DNS and network timeout errors), and clearer DNS failure messaging without leaking credentials. |
| `backend/internal/platform/email/mailer_test.go` | Added `TestSMTPMailer_RespectsCanceledContextWithoutRetrying` to verify canceled contexts abort without retrying. |

---

## 3. DNS & SMTP Connectivity Results

- **Host Windows DNS (`Resolve-DnsName smtp.gmail.com`):** **PASS**
  - `A`: `192.178.211.108`
  - `AAAA`: `2404:6800:4000:1025::6c`
- **Host Windows Port 587 (`Test-NetConnection smtp.gmail.com -Port 587`):** **PASS**
  - `NameResolutionSucceeded: True`
  - `TcpTestSucceeded: True`
  - `InterfaceAlias: WiFi`
- **Live OTP Endpoint (`POST http://127.0.0.1:8081/api/v1/auth/customer/register/initiate`):**
  - DNS resolution & TCP/STARTTLS connection to `smtp.gmail.com:587`: **PASS**
  - Gmail SMTP `AUTH PLAIN` & Live OTP Email Delivery (`Imanyafancygoods@gmail.com`): **PASS** (`"success": true`, `verification_id: "a61cff64-d596-4c83-b703-40d0015c0e95"`, `expires_in_seconds: 300`, `resend_cooldown_seconds: 60`).

---

## 4. Automated Go Test Results

Ran `cd backend; go test -p 2 -count=1 ./...` — **PASSED** (exit code `0`), including:
- `distribution-management/internal/platform/email` (`2.337s`)
- `distribution-management/internal/otp/service` (`2.918s`)
- `distribution-management/internal/auth/service` (`1.154s`)
- `distribution-management/internal/config` (`0.611s`)

---

## 5. Operational Notes

1. **Always run the backend binary on the host Windows network** (not inside a network-isolated sandbox) so outbound DNS and TCP port `587` remain reachable.
2. Keep `SMTP_EMAIL` and `SMTP_PASSWORD` aligned in `backend/.env` / `.env` so `backend/.env` does not override `SMTP_EMAIL` with a different account.
