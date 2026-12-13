import "dotenv/config";
import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end and accessibility tests (milestone M1 exit criterion: axe shows no serious issues).
 * Runs against the production build (`pnpm build` first).
 *
 * Pages under /work read the database: run migrations and `pnpm db:seed` first. The admin tests
 * create their own accounts (e2e/global-setup.ts) and need Redis for rate limits. Locally,
 * apps/web/.env is loaded (DATABASE_URL); CI sets the variables itself.
 *
 * Browser: CI installs Playwright's Chromium. Locally, set PLAYWRIGHT_CHANNEL to use a browser
 * that is already installed instead of downloading one, e.g. "msedge" or "chrome".
 */
const port = 3100;
const channel = process.env.PLAYWRIGHT_CHANNEL;

export default defineConfig({
  testDir: "./e2e",
  // Test accounts for the admin tests (local and CI databases only).
  globalSetup: "./e2e/global-setup.ts",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  // In CI the "github" reporter turns each failure into a check-run annotation, readable without signing in.
  reporter: process.env.CI ? [["list"], ["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    trace: "retain-on-failure",
    ...(channel ? { channel } : {}),
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], ...(channel ? { channel } : {}) } },
    {
      name: "mobile",
      use: { ...devices["Pixel 7"], ...(channel ? { channel } : {}) },
      // The admin tests share one account with two-factor setup: they run once, on desktop.
      testIgnore: /admin\.spec\.ts/,
    },
  ],
  webServer: {
    command: `pnpm start --port ${port} --hostname 127.0.0.1`,
    url: `http://127.0.0.1:${port}/api/health`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    // Real values from the environment (or apps/web/.env) take precedence. The fallbacks only
    // satisfy startup validation; content pages need a real, seeded database.
    env: {
      APP_ENV: process.env.APP_ENV ?? "local",
      DATABASE_URL: process.env.DATABASE_URL ?? "postgresql://e2e:e2e@127.0.0.1:5432/e2e",
      REDIS_URL: process.env.REDIS_URL ?? "redis://127.0.0.1:6379/0",
      ASSESSMENT_SERVICE_URL: process.env.ASSESSMENT_SERVICE_URL ?? "http://127.0.0.1:8000",
      ASSESSMENT_SERVICE_TOKEN: process.env.ASSESSMENT_SERVICE_TOKEN ?? "e2e-token-e2e-token-e2e-token-e2e-token",
      ASSESSMENT_CALLBACK_SECRET: process.env.ASSESSMENT_CALLBACK_SECRET ?? "e2e-callback-e2e-callback-e2e-callback",
      BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET ?? "e2e-auth-e2e-auth-e2e-auth-e2e-auth-e2e",
    },
  },
});
