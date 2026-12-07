import { describe, expect, it, vi } from "vitest";
import { checkReadiness } from "./health";

describe("checkReadiness", () => {
  it("reports ok when every check passes", async () => {
    const report = await checkReadiness([
      { name: "database", run: async () => undefined },
      { name: "redis", run: async () => undefined },
    ]);
    expect(report.status).toBe("ok");
    expect(Object.keys(report.checks)).toEqual(["database", "redis"]);
  });

  it("reports error without exposing the error message", async () => {
    const onError = vi.fn();
    const report = await checkReadiness(
      [
        { name: "database", run: async () => Promise.reject(new Error("password authentication failed for user x")) },
        { name: "redis", run: async () => undefined },
      ],
      { onError },
    );
    expect(report.status).toBe("error");
    expect(report.checks.database?.status).toBe("error");
    expect(report.checks.redis?.status).toBe("ok");
    expect(JSON.stringify(report)).not.toContain("password");
    expect(onError).toHaveBeenCalledWith("database", expect.any(Error));
  });

  it("fails a check that takes longer than the timeout", async () => {
    const report = await checkReadiness(
      [{ name: "slow", run: () => new Promise((resolve) => setTimeout(resolve, 200)) }],
      { timeoutMs: 20 },
    );
    expect(report.checks.slow?.status).toBe("error");
  });
});
