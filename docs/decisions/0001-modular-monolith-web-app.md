# 0001. Modular monolith for the web application

- **Status:** Accepted
- **Date:** 2026-12-06
- **Decided by:** Founder (PRD)

## Context

The platform has many related parts (public website, CRM, projects, reports, admin). Running them as separate services from the start would add deployment, networking and data-consistency work without a clear benefit at this stage.

## Decision

The web application (`apps/web`) is one Next.js codebase and one deployment, divided into modules with clear boundaries (`src/modules/<name>`). Modules talk to each other only through each module's public interface.

## Alternatives Considered

- Microservices for each module: rejected as premature.
- One unstructured Next.js app: rejected because it becomes hard to split or maintain later.

## Consequences

Simple to deploy and develop. Module boundaries must be enforced by code review and lint rules. A module can be extracted later if there is a documented reason.

## References

ARCHITECTURE.md sections 1–4
