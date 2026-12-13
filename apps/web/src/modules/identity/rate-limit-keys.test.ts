import { describe, expect, it } from "vitest";
import { signInAccountRateLimitKey } from "./rate-limit-keys";

describe("signInAccountRateLimitKey", () => {
  it("is the same for any spelling of one address and never contains it", () => {
    const key = signInAccountRateLimitKey("Owner@Example.com ");
    expect(key).toBe(signInAccountRateLimitKey("owner@example.com"));
    expect(key).toMatch(/^signin:account:[0-9a-f]{32}$/);
    expect(key).not.toContain("example");
  });
});
