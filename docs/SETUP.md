# Keep Track — Development Setup

How to run Keep Track on your computer. Written for Windows (PowerShell) and works the same on macOS and Linux.

**Related:** ARCHITECTURE.md (sections 3 and 12), SECURITY.md (section 9)

---

# 1. Requirements

| Tool | Version | Check |
|---|---|---|
| Node.js | 22 LTS (22.12 or newer) | `node --version` |
| pnpm | 10 (installed through Corepack) | `pnpm --version` |
| Python | 3.12 or newer | `python --version` |
| uv | 0.11 or newer | `uv --version` |
| Docker Desktop | Current, with WSL 2 on Windows | `docker compose version` |
| Git | Any recent version | `git --version` |

Install pnpm once with `corepack enable` (run PowerShell as administrator if it fails).

On Windows, keep the project in a folder without spaces and let Git keep LF line endings (`.gitattributes` already sets this).

# 2. First-Time Setup

Run these from the repository root.

```powershell
# 1. JavaScript dependencies (this also generates the Prisma client)
corepack enable
pnpm install

# 2. Python dependencies
cd apps/assessment-service
uv sync
cd ../..

# 3. Environment files (never commit the copies)
copy .env.example .env
copy apps\web\.env.example apps\web\.env
copy apps\assessment-service\.env.example apps\assessment-service\.env
```

Then edit the three files:
- Generate two different random secrets (64 hex characters each), for example with `openssl rand -hex 32`, or in PowerShell:
  `-join ((1..32) | ForEach-Object { '{0:x2}' -f (Get-Random -Max 256) })`
- Put the first in `ASSESSMENT_SERVICE_TOKEN` (root and web) and `SERVICE_TOKEN` (assessment service).
- Put the second in `ASSESSMENT_CALLBACK_SECRET` (root and web) and `CALLBACK_SECRET` (assessment service).
- Choose a database password and use it in `POSTGRES_PASSWORD` (root) and in `DATABASE_URL` (web).

# 3. Create the First Database Migration (once)

Milestone M0 defines the identity and audit tables in `apps/web/prisma/schema.prisma`, but the first migration file has to be generated on a machine that can download Prisma's engine. Do this once, then commit the result:

```powershell
docker compose -f infra/docker-compose.yml --env-file .env up -d postgres
pnpm --filter @keep-track/web db:migrate --name init
```

This creates `apps/web/prisma/migrations/<timestamp>_init/migration.sql`. Commit it. From then on, every schema change is made with `db:migrate --name <change>` and committed with the code.

Then load the seed content (the concept projects for Our Work). It is safe to run again:

```powershell
pnpm --filter @keep-track/web db:migrate
pnpm --filter @keep-track/web db:seed
```

# 4. Running the Project

## Option A — Everything in Docker

```powershell
docker compose -f infra/docker-compose.yml --env-file .env up --build
```

This starts PostgreSQL, two Redis instances, runs migrations, then starts the web app, the web worker, the assessment API and the assessment worker.

## Option B — Infrastructure in Docker, apps on your computer (faster for development)

```powershell
docker compose -f infra/docker-compose.yml --env-file .env up -d postgres redis redis-assessment
pnpm --filter @keep-track/web db:deploy
```

Then, each in its own terminal:

```powershell
pnpm dev                                             # web app        → http://localhost:3000
pnpm --filter @keep-track/web dev:worker             # web worker
cd apps/assessment-service; uv run uvicorn app.main:get_app --factory --reload --port 8000
cd apps/assessment-service; uv run arq app.worker.WorkerSettings
```

## Check that everything is running

| URL | Expected |
|---|---|
| http://localhost:3000 | Placeholder page "Keep Track" |
| http://localhost:3000/api/health | `{"status":"ok"}` |
| http://localhost:3000/api/health/ready | `"status":"ok"` with database and redis checks |
| http://localhost:8000/health | `{"status":"ok", ...}` |
| http://localhost:8000/health/ready | `"status":"ok"` with the redis check |
| http://localhost:8000/docs | API documentation (local only) |

All ports are bound to `127.0.0.1`, so they are not reachable from other devices on your network.

# 5. Checks Before Every Commit

These are the same checks CI runs (`.github/workflows/ci.yml`).

```powershell
pnpm check                                 # type check, lint and tests for all TypeScript packages

cd apps/assessment-service
uv run ruff check . ; uv run ruff format --check . ; uv run mypy ; uv run pytest
```

If you changed the assessment service's API:

```powershell
cd apps/assessment-service; uv run python -m app.export_openapi; cd ../..
pnpm contract:generate
```

Commit both `apps/assessment-service/openapi.json` and `packages/assessment-contract/src/schema.ts`.

## End-to-end and accessibility tests (Playwright)

These run against the production build, in English and Arabic, on a desktop and a mobile viewport, and include the axe accessibility check. Our Work reads the database, so PostgreSQL must be running, migrated and seeded (section 3); the tests use `DATABASE_URL` from `apps/web/.env`. To use a browser you already have instead of downloading one, set `PLAYWRIGHT_CHANNEL`:

```powershell
cd apps/web
pnpm build
$env:PLAYWRIGHT_CHANNEL = "msedge"   # or "chrome"; leave unset after `pnpm exec playwright install chromium`
pnpm test:e2e
```

The tests start the app on port 3100. If a test fails, the report is in `apps/web/playwright-report/` (open it with `pnpm exec playwright show-report`).

# 6. Project Layout

```
apps/web/                    Next.js app (TypeScript)
  prisma/schema.prisma       database schema (Prisma is the only owner, decision 0003)
  messages/                  interface text: en.json and ar.json
  e2e/                       Playwright end-to-end and accessibility tests
  src/app/[locale]/          pages, under /en and /ar
  src/app/api/               API routes (not localized)
  src/components/            shared UI (ui/), site layout (layout/), page sections (marketing/, home/, legal/), JSON-LD (seo/)
  src/i18n/                  locales, navigation helpers, message loading
  src/proxy.ts               Content-Security-Policy nonce and locale redirects
  prisma/seed.ts             seed content (pnpm db:seed)
  src/modules/               business modules (see src/modules/README.md)
  src/lib/                   env validation, database, Redis, logging, health checks
  src/worker/                background worker (BullMQ)
apps/assessment-service/     Python FastAPI service
  app/api/                   HTTP endpoints (internal only)
  app/security/              service authentication; URL guard in M4
  app/worker.py              Arq worker
packages/design-tokens/      brand colors and fonts, with contrast tests
packages/assessment-contract/ TypeScript types generated from the service's OpenAPI
infra/                       Dockerfiles and docker-compose
```

# 7. Troubleshooting

| Problem | Fix |
|---|---|
| "Invalid environment configuration" when starting | A variable is missing or too short. The message names it. Check the `.env` file of that app. |
| `/api/health/ready` returns 503 | PostgreSQL or Redis is not running. Start them with docker compose (section 4). |
| `/en/design-system` returns 404 | The preview page is disabled when `APP_ENV=production`. |
| Port already in use | Another program uses 3000, 5432, 6379, 6380 or 8000. Stop it or change the port mapping in `infra/docker-compose.yml`. |
| Prisma errors about a missing client | Run `pnpm --filter @keep-track/web db:generate`. |
| `pnpm` not found | Run `corepack enable`. |
| Our Work is empty or `/en/work/...` is 404 | Seed the database: `pnpm --filter @keep-track/web db:seed`. |
| "SITE_URL: must be an https:// address outside local" | Set `SITE_URL` to the website's public https address for staging and production. |
| Scripts blocked by "Content Security Policy" in the browser console | Inline scripts need the nonce. Use Next.js `<Script>` or the `JsonLd` component, never a hand-written inline script. |
