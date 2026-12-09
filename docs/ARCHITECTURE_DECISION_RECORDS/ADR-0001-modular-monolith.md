# ADR-0001: Keep the application as a modular monolith

- **Status:** Accepted
- **Date:** 2026-12-09

## Context

Imanya Fancy Goods has a single Go API organized into business domains and a React frontend. The application coordinates tightly related catalog, inventory, checkout, order, procurement, customer, and administration workflows, often requiring database transactions. No verified operational or scaling requirement currently justifies splitting those domains into separately deployed services.

## Decision

Keep the backend as a modular monolith and the frontend as a separately built SPA. Enforce domain ownership and explicit dependency direction inside the backend. Keep integration/provider details behind adapters constructed in the application composition root.

## Consequences

- A single backend deployment remains operationally simple and supports cross-domain transactional workflows.
- Teams must protect module boundaries; a shared database does not justify cross-domain repository access.
- Scaling and deployment are less independently granular than microservices, which is an accepted trade-off at the current stage.
- Revisit only when measured requirements (independent scaling, release autonomy, fault isolation, or ownership) outweigh distributed transaction and operational costs.

## Alternatives considered

- **Microservices:** Rejected for now because no measured need offsets added network, deployment, observability, and data-consistency complexity.
- **Framework-wide rewrite:** Rejected because the existing Go and React architecture is serviceable and an incremental boundary improvement is lower risk.
