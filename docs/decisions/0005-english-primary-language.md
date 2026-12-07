# 0005. English is the primary language

- **Status:** Accepted
- **Date:** 2026-12-06
- **Decided by:** Founder

## Context

The platform is bilingual. A default language is needed for the root URL, fallbacks and the order in which content is written.

## Decision

English is the primary language; Arabic is the second language with full RTL support. `/` redirects to `/ar` only when the browser asks for Arabic first, otherwise to `/en`. A manual choice is remembered.

## Alternatives Considered

- Arabic as primary: not chosen by the founder.

## Consequences

English content is written first and is the fallback when a translation is missing. Arabic must still be complete before launch; Arabic content is localized, not only translated.

## References

ARCHITECTURE.md section 9
