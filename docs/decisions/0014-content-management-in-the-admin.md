# 0014. Content management in the admin

- **Status:** Accepted
- **Date:** 2026-12-14
- **Decided by:** Engineering proposal (milestone M5), approved by the founder on 2026-12-14.

## Context

Milestone M5 adds management of services, case studies (Our Work) and insights in the admin (DEVELOPMENT_ROADMAP.md). Case studies and insights have lived in the database since M2 (DATABASE.md 4.6), with their publication rules in the content module. Service copy lives in the message catalogs (decision 0010), which deferred the `Service` tables to M5. Service routes are fixed by decision 0008.

## Decision

1. **One permission, `content.write`,** for every content page of the admin (`/admin/content`). Every save, publication and archive is audited (`content.*` actions).
2. **Case studies and insights** are created and edited in both languages on one page. A language is published only when all its required fields are filled. The website's rules apply at every save, and the database checks stay as they are:
   - publishing sets `publishedAt` (now, unless a date is given);
   - a `CLIENT_PROJECT` needs the date of the client's permission before it can be published;
   - measured outcomes can be entered only for a `CLIENT_PROJECT`, and every row needs a metric, a value, a measurement date and a source;
   - slugs are lowercase ASCII words joined by hyphens and unique per language. They can still be changed after publication (redirects from old slugs come later).
   - Archiving takes an item off the website without deleting it. Nothing is deleted from the admin.
3. **Services move to the database** as `Service` (one row per fixed service key, decision 0008) and `ServiceTranslation` (title, summary, intro, three deliverables, four "what it includes" items, audience, SEO title and description). There is no slug column, because the routes stay fixed. The navigation keeps its labels in the catalogs.
   - The service pages and cards read the database and **fall back to the catalog text** for a missing row or language. The website never shows an empty service page, and the catalogs remain the reviewed starting copy.
   - The seed copies the catalog text into the database once; editing in the admin takes over from there.
4. **Plain text only,** as before: no HTML, and paragraphs are separated by blank lines.
5. The public content pages are rendered on each request, so a saved change is visible at once; only the admin lists are revalidated.

## Alternatives Considered

- Keeping services in the catalogs: no admin editing, against the roadmap.
- Services in the database without a fallback: an empty or failing database would break the main pages.
- A rich-text editor: HTML from an editor must be sanitized and is harder to keep bilingual and accessible. Not now.

## Consequences

- New tables Service and ServiceTranslation (DATABASE.md 4.6), seeded from the catalogs.
- New permission `content.write`; new admin pages under `/admin/content`.
- Service pages become database-backed (dynamic), with the catalog as a safety net.

## References

DEVELOPMENT_ROADMAP.md (M5); DATABASE.md 4.6; decisions 0008 and 0010.
