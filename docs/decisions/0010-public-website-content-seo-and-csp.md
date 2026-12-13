# 0010. Public website: content sources, SEO and Content-Security-Policy

- **Status:** Accepted
- **Date:** 2026-12-12
- **Decided by:** Engineering proposal (milestone M2), approved by the founder on 2026-12-13

## Context

Milestone M2 builds the public website: homepage, services, solutions, About, Contact, legal pages, Our Work and Insights, with SEO. The documents leave several choices open: where the copy of fixed pages lives, which tables the content module needs now, how indexing is controlled before launch, and how the Content-Security-Policy with nonces (docs/SECURITY.md section 10) works with Next.js. The real content inputs listed in DEVELOPMENT_ROADMAP.md section 5 (contact details, service and About content, concept projects) were not available yet.

## Decision

1. **Fixed pages keep their copy in the message catalogs** (`apps/web/messages/en.json` and `ar.json`): homepage, the four service pages, the two solution pages, About, Contact and the legal pages. Their routes are fixed by decision 0008, and their text is reviewed with the code. The `Service` tables of DATABASE.md 4.6 are created with admin editing in milestone M5, not before.
2. **Our Work and Insights use the content module** (`apps/web/src/modules/content`) with the tables `CaseStudy`, `CaseStudyTranslation`, `InsightPost` and `InsightPostTranslation`. The rules of DATABASE.md 4.6 are enforced twice: in the module (tested) and by database CHECK constraints (a client project needs `clientPermissionAt`; published content needs `publishedAt`). Bodies are plain text split into paragraphs; no HTML from the database is rendered.
3. **Seed content:** the three concept projects from the homepage specification, in both languages, labeled "Concept project" everywhere. No articles, clients or results are seeded; Insights shows an empty state.
4. **All copy written in M2 is a draft for founder review**, in both languages, with no invented metrics, clients, testimonials or contact details. The Contact page offers the assessment and says the contact form is coming (forms arrive in M3). The legal pages carry a visible "Draft for review" notice until a legal advisor approves them. The "Keep Track technology" homepage section is left out until the capabilities it describes exist and are tested (homepage specification section 10).
5. **SEO:** a new `SITE_URL` variable (https required outside local) for canonical URLs, hreflang alternates (`en`, `ar`, `x-default` → English), `sitemap.xml`, Open Graph and schema.org JSON-LD (Organization, WebSite, Service, Article; no address, phone or ratings). **Only `APP_ENV=production` is indexed**: local and staging send `noindex` and a `robots.txt` that disallows everything.
6. **Content-Security-Policy with a per-request nonce** set in `src/proxy.ts` together with locale routing: `script-src 'self' 'nonce-…' 'strict-dynamic'`, `frame-ancestors 'none'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, and `upgrade-insecure-requests` outside local. **Styles allow `'unsafe-inline'`**, because UI libraries set inline styles (for example the dialog's scroll lock); script injection stays blocked.
7. **Every page is rendered per request** (the locale layout calls `connection()`): Next.js can add the nonce only at request time, and one build then serves staging and production with their own `SITE_URL` and `APP_ENV`.
8. **Arabic font: two weights, not preloaded** (changes decision 0009): IBM Plex Sans Arabic keeps 400 and 700. English pages then download no Arabic font, and Arabic pages load half as much before their first paint.

## Alternatives Considered

- Service copy in the database now: needs the admin (M5) to be useful and makes every page depend on the database. Deferred.
- Markdown or HTML bodies for content: needs a sanitizer and more review for little gain before M5. Plain text for now.
- Static pages with a hash-based CSP or `'unsafe-inline'` scripts: hashes do not cover Next.js's per-page inline scripts reliably, and `'unsafe-inline'` scripts defeat the purpose of the policy. Not chosen.
- A nonce for styles as well: the dialog library injects style elements without a nonce, which breaks the mobile menu. Not chosen.

## Consequences

- Pages render on each request. They are light and the database is read only on Our Work and Insights; the homepage still renders when the database is down (its project list falls back to an empty state). Caching can be added in M5 when publishing triggers it.
- End-to-end tests need a migrated and seeded database (`pnpm db:seed`); CI seeds before running them.
- Before launch: the founder reviews all copy in both languages, real contact details replace the Contact placeholder, the legal texts are reviewed, and `SITE_URL` is set for production.
- The Arabic service and solution names (GLOSSARY.md) are used in the draft Arabic copy and still need approval.
- Fonts: the Arabic font is not preloaded, so English pages do not download it, and it keeps two weights (400 and 700; 500 is shown with 400 and 600 with 700), so an Arabic page loads about 90 KB of Arabic fonts instead of 180 KB before its first paint.
- Lighthouse mobile on 2026-12-13, three runs per page, measured locally on a slow machine (CPU benchmark 690 to 960, below what Lighthouse's default throttling assumes): Arabic homepage performance 87 to 88 (first paint 1.7 s, LCP 3.4 s), English 78 to 85 (first paint 1.1 s, LCP 2.8 to 3.0 s); accessibility and best practices 100; SEO 100 apart from the intended `noindex` outside production. What remains is mostly React hydration (about 400 ms on this machine), the framework's baseline. The 90 target must be confirmed on staging.

## References

DEVELOPMENT_ROADMAP.md (M2 and section 5); product/HOMEPAGE_DESIGN_SPECIFICATION.md; product/UX_UI_PRODUCT_SPECIFICATION.md sections 4 and 15; DATABASE.md 4.6; SECURITY.md sections 10 and 12; decisions 0005 and 0008.
