# Keep Track — System Architecture

**Document Version:** 1.0
**Status:** Approved (founder, 2026-12-25)
**Related:** PROJECT_FOUNDATION.md, DATABASE.md, SECURITY.md, DEVELOPMENT_ROADMAP.md

---

# 1. Overview

Keep Track is the name of the company and of the platform. The platform has two deployable parts:

1. **Web application** (`apps/web`): a Next.js modular monolith that serves the public website, the admin dashboard, the CRM, project management, AI reporting and, later, the customer portal and SaaS features.
2. **Assessment service** (`apps/assessment-service`): a Python (FastAPI) service with its own worker that runs website assessments. It is separate from the first release because it handles untrusted external URLs and long-running analysis.

No other services are split out. New capabilities are added as modules inside the web application unless there is a documented reason.

```
                         ┌───────────────────────────────────────────┐
  Visitors / Customers   │            apps/web (Next.js)             │
  Keep Track team  ────► │                                           │
                         │  Public site │ Admin │ Portal (Phase 3)   │
                         │  ─────────── modules ───────────────────  │
                         │  identity · crm · assessments · reports   │
                         │  projects · content · notifications ·     │
                         │  audit · billing (designed, inactive)     │
                         └──────┬──────────────┬──────────────┬──────┘
                                │ Prisma       │ BullMQ       │ HTTPS (OpenAPI,
                                ▼              ▼              │ service token)
                         ┌────────────┐  ┌──────────┐         ▼
                         │ PostgreSQL │  │  Redis   │  ┌──────────────────────────┐
                         └────────────┘  └────┬─────┘  │ apps/assessment-service  │
                                ▲             │        │ FastAPI API + Arq worker │
                                │             ▼        │ URL guard · collectors · │
                         ┌──────┴───────┐ ┌────────┐   │ normalizer · scoring     │
                         │ web worker   │ │ Redis  │◄──┤                          │
                         │ (Node)       │ │ (queue │   └──────┬────────────┬──────┘
                         │ AI reports,  │ │  db 1) │          │ signed     │ fetches public
                         │ emails       │ └────────┘          │ callback   │ websites only
                         └──────────────┘                     ▼            ▼
                                                     apps/web /api/internal   Internet
                                                                       (+ PageSpeed API)
```

# 2. Guiding Decisions

| Decision | Reason |
|---|---|
| Modular monolith for the web app | One codebase, one deployment, clear module boundaries. Splitting later stays possible. |
| Python assessment service from day one | The founder's decision. Python suits HTML parsing, crawling and data processing, and isolating the code that touches untrusted URLs limits the impact of a compromise. |
| Prisma is the only owner of the application schema | Two ORMs writing to the same tables cause drift. The assessment service returns results through an API, and the web app stores them. |
| Keep Track is the platform operator, not a tenant | The Keep Track team works above all customer organizations through platform roles. Customer data is still isolated per organization. |
| Organization ownership from the first release | Avoids rebuilding the data model when the SaaS phase starts. |
| Arabic and English from the first commit | RTL is harder to add later than to build in from the start. |

# 3. Repository Structure

A single Git repository (monorepo):

```
keep-track/
├── apps/
│   ├── web/                        Next.js application (TypeScript)
│   │   ├── prisma/                 schema.prisma, migrations, seed
│   │   ├── messages/               en.json, ar.json (UI translations)
│   │   ├── src/
│   │   │   ├── app/
│   │   │   │   ├── [locale]/       public website (en, ar)
│   │   │   │   ├── admin/          admin dashboard (Keep Track team)
│   │   │   │   ├── portal/         customer portal (Phase 3)
│   │   │   │   └── api/
│   │   │   │       ├── public/     reserved (public forms use server actions)
│   │   │   │       └── internal/   assessment-service callbacks
│   │   │   ├── modules/            business modules (see section 4)
│   │   │   ├── components/         shared UI components
│   │   │   ├── lib/                db client, auth, i18n, logging, env
│   │   │   └── worker/             Node worker entry point (BullMQ)
│   │   └── tests/
│   └── assessment-service/         Python 3.12 (FastAPI)
│       ├── app/
│       │   ├── api/                HTTP endpoints
│       │   ├── security/           URL validation, SSRF guard, safe HTTP client
│       │   ├── collectors/         pagespeed, html, links, technology, security_headers
│       │   ├── findings/           findings catalog (en, ar) and scoring
│       │   ├── pipeline/           runs the collectors and builds the result
│       │   ├── delivery/           signed callback to the web app
│       │   ├── storage/            raw output to S3-compatible storage
│       │   ├── quota/              PageSpeed quota (Redis)
│       │   ├── geo/                hosting country (DB-IP Lite)
│       │   └── worker.py           Arq worker
│       ├── tests/
│       └── pyproject.toml
├── packages/
│   ├── design-tokens/              colors, typography, spacing (shared)
│   └── assessment-contract/        TypeScript types generated from the service's OpenAPI
├── infra/
│   ├── docker-compose.yml          local development
│   └── docker/                     Dockerfiles per app
├── docs/
├── CLAUDE.md
└── .github/workflows/              CI
```

Package management: pnpm workspaces for TypeScript, uv for Python.

# 4. Web Application Modules

Each module lives in `apps/web/src/modules/<name>/` with the same internal layout:

```
modules/crm/
├── schemas.ts       Zod schemas (input validation, API contracts)
├── service.ts       business logic (no React, no HTTP)
├── repository.ts    database access through Prisma
├── policies.ts      authorization rules
├── actions.ts       server actions / route handlers (thin)
├── components/      UI belonging to this module
└── index.ts         the module's public interface
```

Rules:
- Other modules import only from a module's `index.ts`. The one exception: the background worker (`src/worker`) may import a module's `jobs.ts`, an entry without UI, so React code stays out of the worker bundle (enforced in `eslint.config.mjs`).
- UI components never call Prisma directly.
- Every write path validates input with Zod and checks a policy on the server.

| Module | Responsibility | Phase |
|---|---|---|
| identity | Users, sessions, platform roles, organizations, memberships | MVP |
| content | Services, case studies (Our Work), insights, bilingual content | MVP |
| crm | Leads, contacts, activities, statuses, follow-up reminders, proposals, conversion of a won lead into a customer organization (decision 0015) | MVP |
| assessments | Websites, assessment requests, status, communication with the assessment service, stored results | MVP |
| reports | AI report generation, report links, export | MVP |
| projects | Projects of customer organizations: milestones, tasks, link deliverables, internal notes (decision 0015) | MVP (basics) |
| notifications | Email and in-app notifications | MVP |
| audit | Audit log of important actions | MVP |
| portal | Customer-facing views | Phase 3 |
| billing | Plans, subscriptions, usage, quotas | Designed now, active in Phase 4 |

# 5. Assessment Service

## 5.1 Responsibilities

- Validate and normalize URLs again (it never trusts the web app's validation alone).
- Collect permitted public information about a website.
- Normalize raw results into findings with evidence.
- Calculate category scores and the overall score.
- Deliver results to the web app.

It does **not**: store customer data long-term, write to the application database, call the AI model, send emails or know about leads.

## 5.2 API (internal only)

| Method | Endpoint | Purpose |
|---|---|---|
| POST | /v1/assessments | Accept a job: `{ assessment_id, url, locale, checks[] }`. Returns 202. |
| GET | /v1/assessments/{id} | Job status (fallback if a callback is lost) |
| POST | /v1/url-check | Validate a URL without running an assessment (used by the form) |
| GET | /health | Liveness and readiness |

Authentication: a service token in the `Authorization` header. The service is not exposed to the internet.

## 5.3 Pipeline

```
receive job → URL guard → collectors (in parallel, each with a timeout)
            → normalize to findings → score → deliver signed callback
```

Collectors in the first release:

| Collector | Source | Feeds |
|---|---|---|
| pagespeed | Google PageSpeed Insights API (mobile and desktop) | Performance, Accessibility, SEO, Mobile Experience |
| html | Safe HTTP fetch of the homepage, parsed with selectolax | SEO (title, meta, headings, hreflang, canonical), Technical Quality |
| links | Limited crawl of same-site links (max 50 URLs, depth 1) | Technical Quality (broken links) |
| technology | Response headers and HTML signatures | Technology identification (informational, not scored) |
| security_headers | Response headers and TLS of the homepage only | Security section (reported separately, not scored) |

Using the PageSpeed Insights API in the first release means Google's servers load the website, not ours. Running Lighthouse locally (with headless Chrome) is planned later, inside a sandbox whose network access is filtered at the network level, because a browser cannot be protected by the Python URL guard alone. The staged plan for regional measurement and scaling is in [ASSESSMENT_ENGINE_EVOLUTION.md](ASSESSMENT_ENGINE_EVOLUTION.md).

## 5.4 Scoring

Weights from PROJECT_FOUNDATION.md section 6:

| Category | Weight |
|---|---:|
| Performance | 25% |
| SEO | 20% |
| Accessibility | 20% |
| Mobile Experience | 20% |
| Technical Quality | 15% |

- If a category cannot be measured, it is marked `unavailable`, and the overall score is calculated from the remaining weights and labeled "partial".
- Security is never included in the overall score.
- The scoring version is stored with every result (`scoring_version`), so scores from different versions are never compared silently.

## 5.5 Delivering Results

1. The worker sends `POST /api/internal/assessments/{id}/result` to the web app.
2. The request body is signed with HMAC-SHA256 (shared secret, timestamp, maximum age 5 minutes): headers `X-KT-Timestamp` and `X-KT-Signature: v1=<hex of HMAC("{timestamp}.{body}")>`.
3. The web app verifies the signature over the raw body, validates the body with Zod and stores it through Prisma.
4. Callbacks are retried with backoff (2, 5, 15, 30 and 60 seconds; not after a 4xx other than 408, 409 and 429). The web app stores the first result only: a repeated delivery changes nothing.
5. If no result arrives within 3 minutes, the web worker polls `GET /v1/assessments/{id}` every minute; after 30 minutes the assessment is `FAILED` with `TIMEOUT`. A job the service never accepted, or no longer knows after a restart, is sent again by the same worker job.

Raw tool output (for example the full PageSpeed JSON) is stored in object storage; the database keeps a reference. The assessment worker deletes files older than 90 days, daily and when it starts.

# 6. Main Flows

## 6.1 Public Assessment Request

```
1. Visitor fills /assessment (URL, business type, country, language). No contact details (decision 0017).
2. Web app: Zod validation, rate limit, bot protection, basic URL check.
3. Web app creates Website and Assessment (status: QUEUED) without an owner, with a deletion date 30 days later.
4. Web app calls assessment-service POST /v1/assessments.
5. Visitor sees /assessment/[token] with the live status (a random token; only its hash is stored). The measurement time is shown in the visitor's own time zone; without JavaScript it is shown in UTC and labelled as UTC. The admin shows moments the same way (`LocalTime` in `components/ui`); calendar dates without a time, such as a due date, are the same day everywhere and are formatted in UTC.
6. Assessment service runs the pipeline and sends the signed callback.
7. Web app stores results and findings (status: SCORED). The visitor sees the scores.
8. Visitor requests the full report (name, email, optional objective, consent). Web app creates the Lead ("Assessment Completed"), gives it the website and the assessment, notifies the team and queues an AI report job. Without a request, the sweep deletes the assessment after 30 days.
9. Node worker generates the AI report (Arabic or English) from the stored findings; the team reviews it.
10. Status: COMPLETED. Email with a /reports/[token] link is sent.
```

A public request for an address assessed in the last 24 hours copies that result, when it is complete, instead of running again.

## 6.2 Lead to Customer

```
Lead (Qualified) → Proposal (Sent → Accepted) → Organization created for the customer
→ Lead's websites and assessments move to the organization → Project created
→ (Phase 3) customer users are invited to the portal
```

# 7. AI Reporting

- Runs in the Node worker of the web app (module `reports`), not in the assessment service.
- Input: only structured, stored findings and scores. Raw website content is never sent to the model, which limits prompt injection from scanned websites.
- Output: a structured JSON schema (summary, grouped issues, priorities, recommendations), validated with Zod before it is saved.
- Every recommendation refers to one or more finding IDs. Output that refers to findings that do not exist is rejected.
- The report labels verified findings and suggestions separately.
- The model name and prompt version are stored with every report.
- Staff can edit a report before it is sent; changes are recorded (feeds the "AI report correction rate" KPI).

Implementation (M5, decision 0013):
- Report work is durable (decision 0018): the request to write or send is saved on the `AIReport` row, and a queue job only wakes a worker. The worker takes a lease, so concurrent jobs do the work once. Every minute it queues work that has no job.
- When a visitor requests the report (decision 0017), the assessments module queues a job on the BullMQ queue `reports` (`src/lib/report-jobs.ts`, so it does not import the reports module). The web worker writes the report with Claude (`AI_MODEL`, default `claude-opus-5-5`, structured output, server-side refusal fallback) or, without `ANTHROPIC_API_KEY`, with the built-in template writer.
- Findings reach the model under short references (F1, F2...) that the web app maps back to finding IDs; evidence is reduced to numbers, booleans and short strings. A report failing the checks (schema, references, sizes, blocked phrases) is retried once with the problems named, then marked FAILED.
- Every report waits as a DRAFT for the team (`/admin/reports`). Approve-and-send creates a new share link, emails it to the lead's primary contact in the report's language, and completes the assessment. The visitor reads it at `/[locale]/reports/[token]`; printing the page gives the PDF.

# 8. Identity and Access

Two independent levels:

| Level | Roles | Scope |
|---|---|---|
| Platform (Keep Track team) | SUPER_ADMIN, STAFF | All data, according to permissions. Used in /admin. |
| Organization (customers, later agencies) | OWNER, MEMBER | Only their organization's data. Used in /portal. |

- A user can have a platform role, organization memberships, or both.
- Authentication (since M3, decision 0011): Better Auth with database sessions, through server actions only (no public `/api/auth` route). Email and password with mandatory two-factor authentication (TOTP, plus backup codes) for platform roles. Magic link sign-in for customers comes with the portal.
- `/login` and `/admin` are outside the language paths: they have their own root layouts (`app/login`, `app/admin`), take the language from the `NEXT_LOCALE` cookie (the same one the website sets) and are never indexed. Every admin page and server action checks access itself (`requireAdminPage`, `requireAdminAction` in the identity module): the layout is not the authorization boundary.
- Email to the team (since M3): the notifications module puts a job on the `notifications` queue; the web worker sends it by SMTP (Mailpit locally, provider chosen before launch). Emails link to the admin and carry no visitor contact details.
- Authorization runs on the server in each module's `policies.ts`. Hiding a button in the UI is not authorization.

# 9. Internationalization

- Library: next-intl.
- Routes: `/en/...` and `/ar/...`. **English is the primary (default) language.** The root `/` redirects to `/ar` only when the browser asks for Arabic first; in every other case it redirects to `/en`. A visitor's manual language choice is remembered in a cookie and takes precedence.
- `<html lang dir>` is set per locale. Layouts use CSS logical properties (`ms-`, `me-`, `ps-`, `pe-` in Tailwind) so RTL works without separate styles.
- Content in the database (case studies and insights since M2; services with the admin in M5) is stored per locale (see DATABASE.md). The copy of fixed pages (homepage, services, solutions, About, Contact, legal) lives in the message catalogs (decision 0010).
- Fonts: Inter (English), IBM Plex Sans Arabic (Arabic), loaded through next/font.
- Assessment reports are generated in the language the visitor selected.
- Code: `apps/web/src/i18n/` (routing, navigation helpers, message loading), `apps/web/src/proxy.ts` (Content-Security-Policy nonce and locale redirects; Next.js 16 calls middleware "proxy"; API routes and files are excluded), `apps/web/messages/en.json` and `ar.json` (a unit test keeps their keys and placeholders identical). Pages live under `app/[locale]/`.
- Use the `Link`, `redirect` and `usePathname` from `@/i18n/navigation`, never `next/link` directly, so the locale is kept. The exception is `/login` and `/admin` (no locale in the path), which use `next/link` and `next/navigation`.

## 9.1 SEO (milestone M2, decision 0010)

- `SITE_URL` (https outside local) is the base of canonical URLs, hreflang alternates (`en`, `ar`, `x-default` → English), Open Graph URLs, `sitemap.xml` and JSON-LD. Helpers: `apps/web/src/lib/seo.ts` and `lib/structured-data.ts`.
- Only `APP_ENV=production` is indexed. Local and staging send `noindex` and a `robots.txt` that disallows everything.
- `sitemap.xml` lists the fixed pages and every published case study and insight in both languages.
- Structured data states only true facts: Organization, WebSite, Service and Article. No address, phone or ratings until real ones exist.
- Every page is rendered per request: the CSP nonce can only be added at request time, and one build serves every environment.

# 10. Design System

- Tokens in `packages/design-tokens`, exported to Tailwind:

| Token | Value |
|---|---|
| color.navy (primary) | #0B1F44 |
| color.blue (accent, primary actions) | #2563EB |
| color.cyan (secondary highlights) | #06B6D4 |
| color.gray-soft (background) | #F1F5F9 |
| color.slate (secondary text) | #64748B |

- Functional color: error `#B91C1C`, for validation and error messages only (decision 0009).
- Accessible component base: Radix UI primitives (through shadcn/ui), styled with the tokens. Used where behavior is complex (the mobile menu uses Radix Dialog); simple components are plain HTML.
- Every color pair used for text is checked against WCAG 2.2 AA contrast.
- Components: `apps/web/src/components/ui/` (Button, ButtonLink, Input, Card, Container, SkipLink, icons) and `apps/web/src/components/layout/` (Header, Footer, LanguageSelector, Logo). Layouts use logical properties only (`ms-`, `pe-`, `start-`, `end-`), and directional icons flip with `rtl:`.
- Fonts are self-hosted with `next/font/local` (decision 0009).
- Logo: KT monogram SVG (`docs/brand/kt-monogram*.svg`, copied to `apps/web/public/brand/`; app icon `apps/web/src/app/icon.svg`) beside the "Keep Track" wordmark in live text. A unit test keeps the shapes identical everywhere.
- Preview of all components in both languages: `/en/design-system` and `/ar/design-system` (not available in production).
- Page building blocks (M2): `apps/web/src/components/marketing/` (Section, SectionHeading, PageHero, ServiceCard, SolutionCard, CheckList, CtaBand), `components/home/` (homepage sections), `components/legal/` and `components/seo/` (JSON-LD). Secondary text uses slate on white only and navy on soft gray (approved contrast pairs).

# 11. Technology Summary

| Area | Choice |
|---|---|
| Web app | Next.js (App Router), React, TypeScript strict |
| Styling | Tailwind CSS, design tokens |
| Forms and validation | React Hook Form, Zod |
| Database | PostgreSQL, Prisma |
| Web app jobs | BullMQ on Redis |
| Assessment service | Python 3.12, FastAPI, Pydantic v2, httpx, selectolax |
| Assessment jobs | Arq on Redis (separate Redis database from BullMQ) |
| AI | Anthropic Claude API (official TypeScript SDK) with structured outputs (decision 0013) |
| Email | Postmark over SMTP (decision 0016) |
| Files | S3-compatible object storage |
| Monitoring | Sentry (both apps), structured JSON logs |
| CI/CD | GitHub Actions |
| Containers | Docker; docker-compose for local development |

# 12. Environments and Deployment

| Environment | Purpose |
|---|---|
| local | docker-compose: Postgres, Redis, web, web worker, assessment API, assessment worker |
| staging | Same as production, test data only, protected by sign-in |
| production | Public |

Deployment requirements:
- Web app, web worker, assessment API and assessment worker are deployed as separate containers.
- The assessment service is reachable only from the web app's private network (web app and web worker).
- The assessment worker's outbound traffic goes through an egress filter that blocks private and internal address ranges (see SECURITY.md).
- Database migrations run in the deploy step, as a one-off job before the new version starts; they are never run automatically by the app at startup.

Since M7 (decision 0016):
- Production is one VPS running `infra/production/compose.yml` behind Caddy, with images built and pushed by CI.
- The egress filter is host firewall rules on the assessment service's networks, applied before Docker starts and checked in every deploy (decision 0018).
- Backups are nightly encrypted restic snapshots to off-site object storage.
- There is no permanent staging environment yet: the first deployment is a password-protected rehearsal.
- The runbook is OPERATIONS.md.

# 13. Quality Gates (CI)

Every pull request runs:
- Web: `tsc --noEmit`, ESLint, Vitest unit tests, Prisma schema validation.
- Assessment service: ruff, mypy (strict), pytest, including the SSRF test suite.
- Contract check: the TypeScript types in `packages/assessment-contract` match the service's current OpenAPI schema.
- Playwright tests in both languages, on a desktop and a mobile viewport: locale routing, keyboard navigation, the mobile menu, and an axe accessibility check on every page template that fails on serious or critical WCAG 2.2 A/AA issues (since M1). Since M2 also SEO (canonical, hreflang, sitemap, robots), the Content-Security-Policy and content labeling, against a seeded database. Critical flows (assessment request, admin sign-in) are added with their milestones. Since M7, a performance budget on key public pages in both languages (`e2e/performance.spec.ts`): at most 200 KB of compressed JavaScript, 450 KB in total, 40 requests, layout shift 0.1, largest contentful paint 2.5 s.

# 14. Open Decisions

| # | Decision | Owner |
|---|---|---|
| 1 | ~~Hosting provider~~ Decided: one VPS with Docker (decision 0016) | Founder + engineering |
| 2 | ~~Email provider~~ Decided: Postmark (decision 0016) | Engineering |
| 3 | Whether to run local Lighthouse, and when (triggers in ASSESSMENT_ENGINE_EVOLUTION.md) | Engineering, after MVP |
| 4 | How agencies get their own CRM in Phase 4 (see DATABASE.md section 6) | Founder + engineering |
