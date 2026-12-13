import { describe, expect, it } from "vitest";
import { buildContentSecurityPolicy, createNonce } from "./csp";

describe("buildContentSecurityPolicy", () => {
  const production = buildContentSecurityPolicy({ nonce: "abc123", isDevelopment: false, upgradeInsecureRequests: true });

  it("allows only nonce-bearing scripts and never eval in production", () => {
    expect(production).toContain("script-src 'self' 'nonce-abc123' 'strict-dynamic'");
    expect(production).not.toContain("unsafe-eval");
    expect(production).not.toMatch(/script-src[^;]*'unsafe-inline'/);
  });

  it("blocks framing, plugins and foreign base URLs and form targets", () => {
    for (const directive of ["frame-ancestors 'none'", "object-src 'none'", "base-uri 'self'", "form-action 'self'"]) {
      expect(production).toContain(directive);
    }
    expect(production).toContain("upgrade-insecure-requests");
  });

  it("allows frames only from Cloudflare Turnstile", () => {
    expect(production).toContain("frame-src https://challenges.cloudflare.com");
  });

  it("adds eval only in development and skips the https upgrade locally", () => {
    const development = buildContentSecurityPolicy({ nonce: "n", isDevelopment: true, upgradeInsecureRequests: false });
    expect(development).toContain("'unsafe-eval'");
    expect(development).not.toContain("upgrade-insecure-requests");
  });
});

describe("createNonce", () => {
  it("returns a different base64 value of 128 bits each time", () => {
    const first = createNonce();
    expect(first).toMatch(/^[A-Za-z0-9+/]{22}==$/);
    expect(createNonce()).not.toBe(first);
  });
});
