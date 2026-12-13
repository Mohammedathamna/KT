# Modules

Business modules of the web app. Each module lives in its own folder and follows the same layout (see docs/ARCHITECTURE.md section 4):

```
modules/<name>/
├── schemas.ts       Zod schemas (input validation, API contracts)
├── service.ts       business logic (no React, no HTTP)
├── repository.ts    database access through Prisma
├── policies.ts      authorization rules
├── actions.ts       server actions / route handlers (thin)
├── components/      UI belonging to this module
└── index.ts         the module's public interface
```

Rules (enforced by ESLint where possible):
- Import a module only through its index: `@/modules/<name>`.
- UI never imports `@/lib/db` or the Prisma client.
- Every write validates input with Zod and checks a policy on the server.

Modules so far: content (read-only public pages, M2), identity, crm, notifications and audit (M3, decision 0011). Planned: assessments (M4), reports (M5), content management (M5), projects (M6), portal (Phase 3), billing (Phase 4).
