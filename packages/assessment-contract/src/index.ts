/**
 * Contract between the web app and the assessment service.
 *
 * `schema.ts` is generated from apps/assessment-service/openapi.json:
 *   1. uv run python -m app.export_openapi   (in apps/assessment-service)
 *   2. pnpm contract:generate                (at the repository root)
 * CI fails if either file is out of date.
 */
export type { components, operations, paths } from "./schema";
