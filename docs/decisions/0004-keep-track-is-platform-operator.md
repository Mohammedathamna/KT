# 0004. Keep Track is the platform operator, not a customer organization

- **Status:** Accepted
- **Date:** 2026-12-06
- **Decided by:** Founder

## Context

The data model has organizations that own customer data. It had to be decided whether Keep Track itself is one of these organizations.

## Decision

Keep Track is the name of the company and the platform. It is not an organization in the data model. The Keep Track team uses platform roles (SUPER_ADMIN, STAFF) that sit above all organizations. Keep Track's own sales data (leads, proposals) is platform data.

## Alternatives Considered

- Keep Track as the first tenant organization: rejected by the founder.

## Consequences

Clear separation between operating the platform and being a customer of it, which also fits the future SaaS phase. Agencies' own CRM in Phase 4 needs a follow-up decision (DATABASE.md section 6).

## References

ARCHITECTURE.md section 8; DATABASE.md section 2
