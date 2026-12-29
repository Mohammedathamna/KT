# Keep Track web app: Next.js server, background worker and migrations.
# Build context: repository root.  Targets: web, worker, migrate.

ARG NODE_VERSION=22

FROM node:${NODE_VERSION}-bookworm-slim AS base
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH NEXT_TELEMETRY_DISABLED=1
RUN corepack enable
WORKDIR /app

# --- Install dependencies (cached while lockfile and manifests do not change) ---
FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY apps/web/package.json apps/web/
COPY packages/design-tokens/package.json packages/design-tokens/
COPY packages/assessment-contract/package.json packages/assessment-contract/
COPY apps/web/prisma apps/web/prisma
COPY apps/web/prisma.config.ts apps/web/
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile

# --- Build the app and the worker ---
FROM deps AS build
COPY apps/web apps/web
COPY packages packages
RUN pnpm --filter @keep-track/web db:generate && pnpm --filter @keep-track/web build

# --- Migrations (one-off): prisma migrate deploy ---
FROM build AS migrate
WORKDIR /app/apps/web
CMD ["pnpm", "db:deploy"]

# --- Web server (Next.js standalone output) ---
FROM node:${NODE_VERSION}-bookworm-slim AS web
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
WORKDIR /app
COPY --from=build --chown=node:node /app/apps/web/.next/standalone ./
COPY --from=build --chown=node:node /app/apps/web/.next/static ./apps/web/.next/static
USER node
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=3s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "apps/web/server.js"]

# --- Background worker (BullMQ) ---
# Uses the build stage's node_modules. Pruning to production dependencies is a later optimization.
FROM build AS worker
ENV NODE_ENV=production
WORKDIR /app/apps/web
USER node
# The worker touches this file after every healthy minute (src/worker/maintenance.ts).
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=2 \
  CMD node -e "process.exit(Date.now()-require('fs').statSync('/tmp/keep-track-worker-alive').mtimeMs<180000?0:1)"
CMD ["node", "dist/worker.js"]
