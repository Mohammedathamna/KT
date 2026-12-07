import { Writable } from "node:stream";
import pino from "pino";
import { describe, expect, it } from "vitest";
import { redactedPaths } from "./logger";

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
