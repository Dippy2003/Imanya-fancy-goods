# SOLID Principles

Apply these principles pragmatically. A small, cohesive function is preferable to a pattern or abstraction added only to satisfy a letter.

## S — Single Responsibility

- Give each handler one transport boundary, service one use case/business capability, repository one persistence concern, and component one focused rendering or interaction responsibility.
- Split large files/components when their independent state, workflows, or reasons to change can be identified.
- Keep formatting and rendering out of business workflows; keep database and HTTP details out of domain rules.
- Group code by capability, not by technical label alone.

## O — Open/Closed

- Extend behavior through composition, focused interfaces, configuration, and feature-owned components.
- Add a new strategy/adapter when there are real interchangeable behaviors (for example email providers), rather than adding provider checks throughout business code.
- Prefer explicit, exhaustive TypeScript unions and Go switch statements for genuinely closed sets of cases.
- Do not create plugin frameworks or generic registries for hypothetical future requirements.

## L — Liskov Substitution

- Implementations must satisfy the observable contract of their interface, including error semantics, context cancellation, and side effects.
- Keep repository and external-service adapters consistent for empty results, missing records, and transient failures.
- Tests for an interface should run against representative implementations or contract fakes when behavior is security- or money-sensitive.
- Do not use a mock that returns success-shaped defaults for an operation that can fail.

## I — Interface Segregation

- Define interfaces at the consuming layer and include only methods the consumer needs.
- Prefer use-case-specific persistence ports over a generic repository exposing every table operation.
- Separate read and write capabilities when a consumer only needs one.
- Avoid interfaces that duplicate a concrete type without enabling isolation, substitution, or focused testing.

## D — Dependency Inversion

- Business rules depend on domain concepts and small application ports, not on GORM, Gin, Axios, or a provider SDK.
- Place concrete implementations at the edge and inject them through constructors.
- Keep dependency direction inward: domain/application code must not import handlers or infrastructure adapters.
- Keep the composition root responsible for selecting concrete providers and configuration.

## Review prompts

For a change, identify the single responsibility, the relevant extension point, interface contract, consumer-specific methods, and direction of dependencies. Record a deviation when retaining a direct infrastructure dependency is the lowest-risk incremental choice.

See the evidence-based current assessment in [ARCHITECTURE_COMPLIANCE_REPORT.md](./ARCHITECTURE_COMPLIANCE_REPORT.md).
