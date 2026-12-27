# Decision Log

Each significant decision gets one short file here. A decision record explains **what** was decided, **why**, and **what was rejected**, so the reasoning is not lost later.

## When to Write One

Write a record for decisions about architecture, data ownership, security, languages, brand, product scope, or anything that would be expensive to reverse. Small implementation choices do not need one.

## Status Values

- **Proposed:** written, waiting for founder approval.
- **Accepted:** approved and in effect.
- **Superseded by NNNN:** replaced by a later decision. Old records are never deleted or rewritten.

## Decisions

| # | Decision | Status | Date |
|---|---|---|---|
| [0001](0001-modular-monolith-web-app.md) | Modular monolith for the web application | Accepted | 2026-12-06 |
| [0002](0002-python-assessment-service.md) | Python assessment service from the first release | Accepted | 2026-12-06 |
| [0003](0003-prisma-owns-the-schema.md) | Prisma is the only owner of the database schema | Accepted | 2026-12-06 |
| [0004](0004-keep-track-is-platform-operator.md) | Keep Track is the platform operator, not a customer organization | Accepted | 2026-12-06 |
| [0005](0005-english-primary-language.md) | English is the primary language | Accepted | 2026-12-06 |
| [0006](0006-pagespeed-api-first.md) | PageSpeed Insights API instead of local Lighthouse in the first release | Accepted | 2026-12-06 |
| [0007](0007-brand-colors.md) | Brand colors from the identity board | Accepted | 2026-12-06 |
| [0008](0008-sitemap-and-services.md) | Unified sitemap and four services | Accepted | 2026-12-06 |
| [0009](0009-bilingual-shell-and-ui-foundation.md) | Bilingual shell and UI foundation choices | Accepted | 2026-12-10 |
| [0010](0010-public-website-content-seo-and-csp.md) | Public website: content sources, SEO and Content-Security-Policy | Accepted | 2026-12-12 |
| [0011](0011-sign-in-lead-capture-and-notifications.md) | Sign-in, lead capture and notifications | Accepted | 2026-12-13 |
| [0012](0012-assessment-engine-first-release.md) | Assessment engine: first release | Accepted | 2026-12-14 |
| [0013](0013-ai-reports-first-release.md) | AI reports: first release | Accepted | 2026-12-14 |
| [0014](0014-content-management-in-the-admin.md) | Content management in the admin | Accepted | 2026-12-14 |
| [0015](0015-proposals-conversion-and-projects.md) | Proposals, lead conversion and projects | Accepted | 2026-12-14 |
| [0016](0016-production-hosting-and-operations.md) | Production hosting and operations | Accepted | 2026-12-14 |
| [0017](0017-website-first-assessment-form.md) | Website first, contact details when the report is requested | Accepted | 2026-12-25 |
| [0018](0018-reliability-under-failure.md) | Work and limits that survive failures | Proposed | 2026-12-27 |

## Template

Copy this into a new file named `NNNN-short-title.md` (next number, lowercase, hyphens):

```markdown
# NNNN. Title

- **Status:** Proposed
- **Date:** YYYY-MM-DD
- **Decided by:** 

## Context

What problem or question led to this decision?

## Decision

What was decided, stated clearly.

## Alternatives Considered

- Option: why it was not chosen.

## Consequences

What becomes easier, what becomes harder, what follow-up is needed.

## References

Related documents and sections.
```
