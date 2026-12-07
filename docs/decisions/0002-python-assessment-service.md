# 0002. Python assessment service from the first release

- **Status:** Accepted
- **Date:** 2026-12-06
- **Decided by:** Founder

## Context

The PRD originally planned to move the assessment engine to Python only "when its separation becomes justified". The assessment engine processes untrusted URLs and long-running analysis, and Python has strong tools for HTML parsing and data processing.

## Decision

The assessment engine is built in Python (FastAPI, Pydantic, Arq worker) as a separate service (`apps/assessment-service`) from the first release. It is the only service outside the web monolith.

## Alternatives Considered

- Start in Node.js inside the web app and migrate later: rejected by the founder to avoid a rewrite.

## Consequences

Two languages in the project (TypeScript and Python), two CI pipelines and an API contract to keep in sync. In return, the code that touches untrusted websites is isolated from the main application and its database.

## References

ARCHITECTURE.md section 5; CLAUDE.md
