# Keep Track — Development Roadmap

**Document Version:** 1.0
**Status:** Approved (founder, 2026-12-25)
**Related:** PROJECT_FOUNDATION.md (sections 12 and 15), ARCHITECTURE.md

---

# 1. How This Roadmap Works

- Work is split into milestones. Each milestone ends with something that can be shown and tested.
- A milestone is finished only when its exit criteria are met, not when its time runs out.
- Durations are not set yet. They will be estimated once the team size is known.
- The order follows the implementation principle in the UX specification: design system and public pages first, then lead capture, then assessment, then the rest.

# 2. Phase 1–2: First Release (MVP)

The MVP covers the 12 items in PROJECT_FOUNDATION.md section 12.

## M0 — Foundation
- Monorepo (pnpm workspaces + uv), apps/web, apps/assessment-service, packages.
- docker-compose: PostgreSQL, Redis, both apps and both workers.
- CI: type checks, lint, tests for both apps; secret scanning.
- Environment validation in both apps.
- Prisma set up with the identity tables and AuditLog.
- Sentry and structured logging.
- Design tokens package with the approved colors and fonts.

**Exit criteria:** `docker compose up` starts everything locally; CI runs green on an empty feature; no secrets in the repository.

## M1 — Design System and Bilingual Shell
- next-intl, `/en` and `/ar` routes, `lang` and `dir` on the page.
- Base components (buttons, inputs, cards, navigation, footer, language selector) with RTL support.
- Header and footer according to the homepage specification.
- Accessibility basics: focus states, keyboard navigation, reduced motion.

**Exit criteria:** Component preview page works in both languages; automated accessibility check (axe) shows no serious issues.

## M2 — Public Website
- Homepage (all sections from the homepage specification).
- Services overview and the four service pages.
- Solutions: e-commerce and service businesses.
- About, Contact, legal pages.
- Our Work and Insights pages using the content module (managed through the admin in M5; seed content until then).
- SEO: metadata per language, hreflang, sitemap.xml, robots.txt, structured data.

**Exit criteria:** All public routes in both languages; Lighthouse performance and accessibility at least 90 on the homepage (mobile); concept projects clearly labeled; no invented metrics, clients or contact details.

## M3 — Lead Capture and Admin Sign-in
- Contact and consultation forms → Lead + Contact + Activity.
- Rate limits and bot protection.
- Admin sign-in with two-factor authentication; SUPER_ADMIN created by the seed.
- Admin: leads list, lead detail, status changes, notes, assignment, follow-up date.
- Email notification to the team for new leads.

**Exit criteria:** A form submission appears in the admin within seconds; every status change is in the audit log; a user without a platform role cannot open /admin.

## M4 — Assessment Engine (Python)
- FastAPI service with the internal API and Arq worker.
- Safe HTTP client and URL guard with the full SSRF test suite.
- Collectors: pagespeed, html, links, technology, security_headers.
- Normalizer, findings catalog (rule codes, bilingual titles), scoring with version.
- Signed callback and status polling.
- PSI quota protection (Level 0 in ASSESSMENT_ENGINE_EVOLUTION.md): result reuse, budgets per use, shared rate limiter, quota alerts, graceful degradation.
- Tracking of the signals in ASSESSMENT_ENGINE_EVOLUTION.md section 3 (PSI usage, throttling, hosting country of assessed sites, lab vs field gap).
- Web app: assessment form at /assessment, status page, storing results, admin views of assessments and findings.
- Lead status updates automatically (Assessment Pending → Assessment Completed).

**Exit criteria:** A real website is assessed end to end; internal and private addresses are blocked (tests and a manual check on staging); a website that does not respond produces a clear FAILED status; the same input gives the same score with the same scoring version.

## M5 — AI Reports and Content Management
- Node worker (BullMQ) and the AI report job.
- Structured output, validation, finding-ID references, blocked phrases.
- Report page /reports/[token] in both languages, PDF export.
- Staff review: edit, approve, send; the original AI version is kept.
- Email to the visitor with the report link.
- Admin: management of services, case studies (with kind and permission rules) and insights.

**Exit criteria:** Every statement in a sample of reports can be traced to a finding; Arabic and English reports reviewed by a native speaker; report links expire and can be revoked.

## M6 — Projects (basics)
- Proposals linked to leads.
- Converting a won lead: organization created, websites and assessments moved to it.
- Projects with milestones, tasks, deliverables and internal notes.
- Admin overview: leads by status, assessments this week, active projects.

**Exit criteria:** The full path from form submission to an active project works in the admin; all ownership changes are in the audit log.

## M7 — Hardening and Launch
- Security checklist in SECURITY.md section 14.
- Playwright tests for critical flows in both languages.
- Performance budget check, accessibility review of key pages (manual, both languages).
- Privacy policy, terms and scanner information page reviewed.
- Production deployment, backups, monitoring alerts, a tested restore.

**Exit criteria:** All checklist items done; the founder approves the production website.

# 3. After the MVP

| Phase | Content | Starts when |
|---|---|---|
| Phase 3 — Customer Portal | Customer sign-in (magic link), their assessments, reports, proposals, project progress, deliverables, support requests. Row-level security enabled before launch. | The MVP is live and there are paying customers |
| Phase 4 — Agency SaaS | Agency organizations, plans, subscriptions, quotas, billing, agency CRM decision (DATABASE.md section 6), white-label reports | There is confirmed demand from agencies |
| Phase 5 — Public API and Integrations | API keys, public assessment API, webhooks, integrations | Phase 4 is stable |
| Phase 6 — Benchmarking and Industry Intelligence | Comparison by industry and country based on collected, anonymized assessment data | There is enough data to make comparisons meaningful |

Candidate improvements between phases (not committed):
- Regional measurement and scaling beyond the PSI quota, in levels with clear triggers: see [ASSESSMENT_ENGINE_EVOLUTION.md](ASSESSMENT_ENGINE_EVOLUTION.md).
- Periodic re-assessment for maintenance customers.
- Consultation scheduling.
- Pricing page, once fixed packages are defined.

# 4. Definition of Done (every feature)

- Follows CLAUDE.md and the docs in this folder.
- Input validated on the server; authorization checked on the server.
- Works in Arabic (RTL) and English (LTR).
- Responsive and keyboard accessible.
- Tests for business logic; type checks and lint pass in CI.
- Important actions recorded in the audit log.
- Documentation updated if behavior or data changed.

# 5. Decisions Needed Before M2

Decided: English is the primary language; Arabic is the second language.

Still open (M0 and M1 can start without them):
1. Real contact details and social accounts to show (or none yet).
2. Content for the four service pages and the About page, in both languages.
3. The three concept projects for Our Work.
4. ~~Hosting provider~~ Decided: one VPS with Docker and Postmark for email (decision 0016).
