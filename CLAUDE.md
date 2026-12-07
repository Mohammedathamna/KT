
# Keep Track — Engineering Instructions

## Project Overview

Keep Track is a bilingual digital modernization
company powered by an integrated SaaS platform.

The application serves:
- Public website visitors
- Business customers
- Internal staff
- Administrators
- Future agency organizations

## Engineering Principles

1. Follow the approved PRD.
2. Follow the architecture documentation.
3. Use TypeScript strict mode (web app) and
   typed Python with mypy strict (assessment
   service).
4. Prefer modular and reusable code.
5. Keep business logic outside UI components.
6. Validate all external inputs.
7. Enforce authorization server-side.
8. Never expose secrets in frontend code.
9. Never commit credentials or .env files.
10. Write tests for critical business logic.
11. Keep Arabic RTL and English LTR support.
12. Preserve existing functionality when modifying modules.

## Architecture Rules

- Use modular monolith architecture for the main
  application (Next.js, apps/web).
- The assessment engine is a separate Python
  (FastAPI) service (apps/assessment-service).
  This is the only service outside the monolith.
- Keep modules independently organized.
- Use PostgreSQL as the primary database.
- Use Prisma for database access. Prisma is the
  only owner of the application schema; the
  assessment service never writes to it directly.
- Use background workers for long-running jobs.
- Keep assessment processing isolated.
- Use explicit API contracts (OpenAPI between
  the web app and the assessment service).
- Avoid further microservices.
- Keep Track is the platform operator, not a
  customer organization. Staff roles are
  platform-level, above all organizations.
- See docs/ARCHITECTURE.md, docs/DATABASE.md
  and docs/SECURITY.md before changing a module.

## Documentation

- Start with docs/README.md (index and order
  of precedence when documents disagree).
- Record every significant technical or product
  decision in docs/decisions/ using the template.
- Use the terms defined in docs/GLOSSARY.md in
  code, UI text and documents.
- Update documentation in the same change as
  the code it describes.

## Security Rules

- Treat external website URLs as untrusted input.
- Prevent SSRF and internal network access.
- Validate and normalize URLs.
- Apply rate limits.
- Enforce organization-level data isolation.
- Do not run intrusive security tests without
  explicit authorization.
- Do not expose private customer information.
- Log important administrative actions.

## UI Rules

- Support Arabic and English.
- Implement proper RTL and LTR layouts.
- Use reusable design tokens.
- Ensure responsive behavior.
- Maintain accessibility.
- Avoid unnecessary animations.
- Keep visual consistency.

## Development Workflow

Before implementing a feature:

1. Inspect relevant files.
2. Read related documentation.
3. Explain the implementation plan.
4. Identify risks and dependencies.
5. Implement the smallest complete change.
6. Run relevant tests.
7. Run lint and type checks.
8. Report changed files and remaining issues.

Library versions are recent (Next.js 16, Prisma 7,
Zod 4, Tailwind CSS 4). Their APIs differ from older
versions: check the documentation bundled with the
installed version (for Next.js:
apps/web/node_modules/next/dist/docs) before using
an unfamiliar API.

Do not claim tests passed unless they were executed.

Do not perform large unrelated refactors.

Do not change approved architecture without
explaining the reason and obtaining approval.
