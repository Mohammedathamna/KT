import "dotenv/config";

/** Points this process at the test database and turns off every outside service. */
const url = new URL(process.env.DATABASE_URL ?? "postgresql://missing:missing@localhost:5432/missing");
if (!["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) {
  throw new Error("Integration tests run against a local PostgreSQL only.");
}
if (!url.pathname.endsWith("_integration_test")) url.pathname += "_integration_test";
process.env.DATABASE_URL = url.toString();
process.env.APP_ENV = "local";
process.env.LOG_LEVEL = "fatal";
process.env.ANTHROPIC_API_KEY = "";
process.env.SENTRY_DSN = "";
process.env.SMTP_URL = "";
