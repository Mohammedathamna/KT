# 0003. Prisma is the only owner of the database schema

- **Status:** Accepted
- **Date:** 2026-12-06
- **Decided by:** Engineering proposal, approved by the founder

## Context

With two services in two languages, both could write to PostgreSQL. Two ORMs on the same tables lead to schema drift and duplicated validation.

## Decision

Only the web app (through Prisma migrations) defines and writes the application schema. The assessment service has no database access. It returns results through a signed HTTP callback (HMAC-SHA256), and the web app validates and stores them. Raw tool output goes to object storage.

## Alternatives Considered

- Shared database with SQLAlchemy in Python: rejected (two schema owners).
- Separate database for the assessment service: rejected as unnecessary for now.

## Consequences

One source of truth for the schema; the assessment service stays stateless and easier to secure. Requires idempotent callback handling and a polling fallback.

## References

ARCHITECTURE.md section 5.5; DATABASE.md section 1
