import { Writable } from "node:stream";
import pino from "pino";
import { describe, expect, it } from "vitest";
import { createLogger, redactedPaths, reportableError, setErrorReporter } from "./logger";

function captureLogger() {
  const lines: string[] = [];
  const stream = new Writable({
    write(chunk, _encoding, callback) {
      lines.push(chunk.toString());
      callback();
    },
  });
  const log = pino({ redact: { paths: redactedPaths, censor: "[redacted]" } }, stream);
  return { log, lines };
}

describe("logger redaction", () => {
  it("removes secrets and personal data at the top level and one level deep", () => {
    const { log, lines } = captureLogger();
    log.info(
      {
        password: "p@ss",
        token: "tok-123",
        email: "owner@example.com",
        user: { email: "staff@example.com", passwordHash: "hash", id: "u1" },
        req: { headers: { authorization: "Bearer abc", cookie: "session=xyz" } },
      },
      "test",
    );
    const output = lines.join("");
    for (const value of ["p@ss", "tok-123", "owner@example.com", "staff@example.com", "hash", "Bearer abc", "session=xyz"]) {
      expect(output).not.toContain(value);
    }
    expect(output).toContain("u1");
  });
});

describe("errors sent to Sentry", () => {
  it("carry the fixed message, class, code and stack, never the error's own text or fields", () => {
    const cause = Object.assign(new TypeError("550 no such user owner@example.com"), { code: "EENVELOPE" });
    const safe = reportableError([{ err: cause, email: "owner@example.com" }, "job failed"]);
    expect(safe.message).toBe("job failed (EENVELOPE)");
    expect(safe.name).toBe("TypeError");
    expect(safe.stack).toMatch(/\n\s+at /);
    expect(`${safe.stack}${JSON.stringify(safe)}`).not.toContain("owner@example.com");
  });

  it("are reported for errors only", () => {
    const seen: string[] = [];
    setErrorReporter((error) => seen.push(error.message));
    const log = createLogger();
    log.warn("a warning");
    log.child({ component: "x" }).error({ id: 1 }, "an error");
    setErrorReporter(undefined);
    expect(seen).toEqual(["an error"]);
  });
});
