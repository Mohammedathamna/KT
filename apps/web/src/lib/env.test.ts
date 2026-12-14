import { describe, expect, it } from "vitest";
import { EnvValidationError, parseServerEnv } from "./env";

const valid = {
  NODE_ENV: "test",
  APP_ENV: "local",
  DATABASE_URL: "postgresql://keeptrack:pw@localhost:5432/keeptrack",
  REDIS_URL: "redis://localhost:6379/0",
  ASSESSMENT_SERVICE_URL: "http://localhost:8000",
  ASSESSMENT_SERVICE_TOKEN: "a".repeat(32),
  ASSESSMENT_CALLBACK_SECRET: "b".repeat(32),
  BETTER_AUTH_SECRET: "s".repeat(32),
};

describe("parseServerEnv", () => {
  it("accepts a valid configuration and applies defaults", () => {
    const env = parseServerEnv(valid);
    expect(env.LOG_LEVEL).toBe("info");
    expect(env.SENTRY_DSN).toBeUndefined();
  });

  it("treats an empty SENTRY_DSN as not set", () => {
    expect(parseServerEnv({ ...valid, SENTRY_DSN: "" }).SENTRY_DSN).toBeUndefined();
  });

  it("defaults SITE_URL to the local address and removes a trailing slash", () => {
    expect(parseServerEnv(valid).SITE_URL).toBe("http://localhost:3000");
    expect(parseServerEnv({ ...valid, SITE_URL: "https://keeptrack.example/" }).SITE_URL).toBe("https://keeptrack.example");
  });

  it("requires an https SITE_URL outside local", () => {
    const staging = { ...valid, APP_ENV: "staging", ASSESSMENT_CALLBACK_SECRET: "d".repeat(32), ANTHROPIC_API_KEY: "test-key" };
    expect(() => parseServerEnv(staging)).toThrow(/SITE_URL/);
    expect(parseServerEnv({ ...staging, SITE_URL: "https://staging.keeptrack.example" }).SITE_URL).toBe(
      "https://staging.keeptrack.example",
    );
  });

  it("rejects a missing DATABASE_URL", () => {
    expect(() => parseServerEnv({ ...valid, DATABASE_URL: undefined })).toThrow(EnvValidationError);
  });

  it("rejects a non-PostgreSQL database URL", () => {
    expect(() => parseServerEnv({ ...valid, DATABASE_URL: "mysql://localhost/db" })).toThrow(/PostgreSQL/);
  });

  it("rejects short secrets", () => {
    expect(() => parseServerEnv({ ...valid, ASSESSMENT_SERVICE_TOKEN: "short" })).toThrow(/at least 32/);
  });

  it("requires different secrets per direction outside local", () => {
    const same = "c".repeat(40);
    expect(() =>
      parseServerEnv({
        ...valid,
        APP_ENV: "staging",
        SITE_URL: "https://staging.keeptrack.example",
        ASSESSMENT_SERVICE_TOKEN: same,
        ASSESSMENT_CALLBACK_SECRET: same,
      }),
    ).toThrow(/must differ/);
  });

  it("never includes secret values in error messages", () => {
    const secret = "super-secret-value";
    try {
      parseServerEnv({ ...valid, ASSESSMENT_SERVICE_TOKEN: secret });
      expect.unreachable();
    } catch (error) {
      expect(String(error)).not.toContain(secret);
    }
  });

  it("requires email and bot protection settings in production", () => {
    const production = {
      ...valid,
      APP_ENV: "production",
      SITE_URL: "https://keeptrack.example",
      ASSESSMENT_CALLBACK_SECRET: "d".repeat(32),
      ANTHROPIC_API_KEY: "test-key",
    };
    expect(() => parseServerEnv(production)).toThrow(/SMTP_URL: required in production/);
    const complete = {
      ...production,
      SMTP_URL: "smtp://mail.example:587",
      LEAD_NOTIFICATION_TO: "team@keeptrack.example",
      TURNSTILE_SITE_KEY: "site",
      TURNSTILE_SECRET_KEY: "secret",
    };
    expect(parseServerEnv(complete).LEAD_NOTIFICATION_TO).toBe("team@keeptrack.example");
  });

  it("requires the Claude API key outside local and defaults the report model", () => {
    expect(parseServerEnv(valid).AI_MODEL).toBe("claude-opus-5-5");
    expect(parseServerEnv(valid).ANTHROPIC_API_KEY).toBeUndefined();
    const staging = { ...valid, APP_ENV: "staging", SITE_URL: "https://staging.keeptrack.example", ASSESSMENT_CALLBACK_SECRET: "d".repeat(32) };
    expect(() => parseServerEnv(staging)).toThrow(/ANTHROPIC_API_KEY: required outside local/);
  });

  it("rejects half a Turnstile configuration and a short sign-in secret", () => {
    expect(() => parseServerEnv({ ...valid, TURNSTILE_SITE_KEY: "site" })).toThrow(/set both or neither/);
    expect(() => parseServerEnv({ ...valid, BETTER_AUTH_SECRET: "short" })).toThrow(/BETTER_AUTH_SECRET/);
  });
});
