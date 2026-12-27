import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

/**
 * Integration tests with a real PostgreSQL and Redis (`pnpm test:integration`). They use their
 * own database, "<DATABASE_URL name>_integration_test", so development data is never touched.
 */
export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    environment: "node",
    include: ["integration/**/*.test.ts"],
    globalSetup: ["integration/global-setup.ts"],
    setupFiles: ["integration/env.ts"],
    fileParallelism: false,
    testTimeout: 20_000,
    hookTimeout: 60_000,
  },
});
