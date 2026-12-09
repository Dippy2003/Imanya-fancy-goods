# Design Patterns

Use a pattern only when it reduces real coupling or clarifies a recurring problem. Prefer the simplest implementation that preserves the required behavior.

## Patterns used or appropriate here

| Pattern | Appropriate use in this application | Guardrail |
|---|---|---|
| Modular monolith / bounded contexts | Keep catalog, orders, inventory, procurement, customers, and other business areas cohesive in one deployable backend. | Communicate through explicit contracts; do not let modules reach into each other's persistence details. |
| Handler / service / repository | Separate Gin transport, business workflows, and database queries. | A handler should not build repository queries; a service should not be a thin pass-through for every CRUD call without a use-case reason. |
| Dependency injection | Select database, email, storage, and AI implementations in the composition root. | Prefer constructor injection; do not add a service locator or global mutable dependencies. |
| Repository | Encapsulate persistence queries and model mapping behind a consumer-appropriate contract. | Do not expose ORM handles through service APIs or make a repository own business workflows. |
| DTO / adapter | Translate HTTP input/output and provider-specific payloads to application types. | Keep public contracts stable and avoid exposing persistence entities. |
| Strategy | Choose among genuinely interchangeable email, storage, or AI provider implementations. | Keep provider selection outside domain policy; avoid one-off strategies for a single fixed path. |
| Middleware | Apply cross-cutting HTTP behavior such as authentication, authorization, logging, recovery, CORS, and rate limits. | Keep business rules and endpoint-specific data access out of generic middleware. |
| Observer/event | Use for a decoupled follow-up action only when synchronous orchestration is insufficient. | Define delivery, retry, ordering, and idempotency semantics before introducing asynchronous events. |
| Transaction / unit of work | Ensure multi-step order, inventory, procurement, and profile updates are atomic. | Keep boundaries explicit and test rollback behavior; avoid leaking GORM throughout domain APIs. |

## Avoid

- Abstract factories, generic repositories, plugin systems, event buses, or CQRS solely for architectural appearance.
- Interfaces with no independent consumer or test seam.
- Duplicated service layers that only forward arguments.
- Frontend global state for data that is local to one feature.

When a pattern changes module boundaries or deployment assumptions, record the rationale and alternatives in an ADR under `docs/ARCHITECTURE_DECISION_RECORDS/`.
