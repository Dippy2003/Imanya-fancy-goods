# Project Architecture

This file is retained as a compatibility link for older references. The current module map, target boundaries, deployment model, security controls, and development workflow are maintained in [ARCHITECTURE.md](./ARCHITECTURE.md).

## Current summary

- The backend is a Go modular monolith organized by business capability under `backend/internal/`.
- The React + TypeScript frontend is a feature-oriented SPA under `frontend/src/`.
- The Go application composition root wires handlers, services, repositories, middleware, and platform adapters.
- HTTP APIs are versioned under `/api/v1`; PostgreSQL schema changes are managed through append-only SQL migrations.
- PostgreSQL integration tests require an explicit local disposable `*_test` database and opt-in.
- The legacy seeded administrator is disabled by migration `000016` and can only be activated with a private password through `backend/cmd/bootstrap-admin`.

For contributor rules, see [CODING_STANDARDS.md](./CODING_STANDARDS.md), [SECURITY_ARCHITECTURE.md](./SECURITY_ARCHITECTURE.md), and [TESTING_STRATEGY.md](./TESTING_STRATEGY.md). Current gaps and remediation status are recorded in [ARCHITECTURE_COMPLIANCE_REPORT.md](./ARCHITECTURE_COMPLIANCE_REPORT.md) and [ARCHITECTURE_REMEDIATION_REPORT.md](./ARCHITECTURE_REMEDIATION_REPORT.md).
