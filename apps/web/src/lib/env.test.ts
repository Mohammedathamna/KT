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
      parseServerEnv({ ...valid, APP_ENV: "staging", ASSESSMENT_SERVICE_TOKEN: same, ASSESSMENT_CALLBACK_SECRET: same }),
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
});
