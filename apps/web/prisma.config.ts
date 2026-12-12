import "dotenv/config";
import { defineConfig } from "prisma/config";

// DATABASE_URL is required for migrate and studio. `prisma generate` does not
// need a database, so installs (CI, Docker builds) work without it.
const databaseUrl = process.env.DATABASE_URL;

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    // `pnpm db:seed` (idempotent; see prisma/seed.ts).
    seed: "tsx prisma/seed.ts",
  },
  ...(databaseUrl ? { datasource: { url: databaseUrl } } : {}),
});
