import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { createAccessToken, hashAccessToken, isWellFormedAccessToken, normalizePublicUrl, optOutCandidates, optOutHost, verifyCallbackSignature } from "./rules";

describe("normalizePublicUrl", () => {
  it.each([
    ["example.com", "https://example.com/"],
    ["  HTTP://Shop.Example.COM/path?x=1#top ", "http://shop.example.com/path?x=1"],
    ["https://www.example.com.", "https://www.example.com/"],
    ["https://مثال.السعودية", "https://xn--mgbh0fb.xn--mgberp4a5d4ar/"],
  ])("accepts %s", (raw, expected) => {
    expect(normalizePublicUrl(raw)).toMatchObject({ ok: true, url: expected });
  });

  it.each([
    ["", "invalid"],
    ["ftp://example.com", "scheme"],
    ["javascript:alert(1)", "scheme"],
    ["https://example.com:8443/", "port"],
    ["example.com:22", "port"],
    ["https://user:pw@example.com/", "credentials"],
    ["http://127.0.0.1/", "ip"],
    ["http://2130706433/", "ip"],
    ["http://0x7f.1/", "ip"],
    ["http://[::1]/", "ip"],
    ["http://169.254.169.254/latest/", "ip"],
    ["localhost", "internal"],
    ["https://db.internal/", "internal"],
    ["https://printer.local/", "internal"],
    ["https://intranet/", "invalid"],
  ])("refuses %s (%s)", (raw, problem) => {
    expect(normalizePublicUrl(raw)).toEqual({ ok: false, problem });
  });
});

describe("access tokens", () => {
  it("are random, well formed and stored only as a hash", () => {
    const first = createAccessToken();
    const second = createAccessToken();
    expect(first.token).not.toBe(second.token);
    expect(isWellFormedAccessToken(first.token)).toBe(true);
    expect(first.hash).toBe(hashAccessToken(first.token));
    expect(first.hash).toMatch(/^[0-9a-f]{64}$/);
    expect(isWellFormedAccessToken("../../etc/passwd")).toBe(false);
  });
});

describe("verifyCallbackSignature", () => {
  const secret = "c".repeat(40);
  const body = '{"assessment_id":"x"}';
  const sign = (timestamp: number, text = body) =>
    `v1=${createHmac("sha256", secret).update(`${timestamp}.${text}`).digest("hex")}`;

  it("accepts a fresh signature of the exact body", () => {
    expect(verifyCallbackSignature({ secret, timestamp: "1000", signature: sign(1000), body, nowSeconds: 1100 })).toBe(true);
  });

  it("refuses a changed body, a wrong secret, an old or future timestamp and bad formats", () => {
    const base = { secret, timestamp: "1000", signature: sign(1000), body, nowSeconds: 1000 };
    expect(verifyCallbackSignature({ ...base, body: '{"assessment_id":"y"}' })).toBe(false);
    expect(verifyCallbackSignature({ ...base, secret: "d".repeat(40) })).toBe(false);
    expect(verifyCallbackSignature({ ...base, nowSeconds: 1301 })).toBe(false);
    expect(verifyCallbackSignature({ ...base, nowSeconds: 699 })).toBe(false);
    expect(verifyCallbackSignature({ ...base, signature: null })).toBe(false);
    expect(verifyCallbackSignature({ ...base, signature: sign(1000).slice(3) })).toBe(false);
    expect(verifyCallbackSignature({ ...base, signature: "v1=abcd" })).toBe(false);
    expect(verifyCallbackSignature({ ...base, timestamp: "1e3" })).toBe(false);
  });
});

describe("host opt-out list", () => {
  it("stores what the team types as a bare host without www.", () => {
    expect(optOutHost("https://www.Example.com/contact")).toEqual({ ok: true, host: "example.com" });
    expect(optOutHost("shop.example.com")).toEqual({ ok: true, host: "shop.example.com" });
    expect(optOutHost("not a site")).toMatchObject({ ok: false });
    expect(optOutHost("http://localhost")).toEqual({ ok: false, problem: "internal" });
  });

  it("matches the host itself and every parent domain", () => {
    expect(optOutCandidates("www.shop.example.co.uk")).toEqual(["shop.example.co.uk", "example.co.uk", "co.uk"]);
    expect(optOutCandidates("example.com")).toEqual(["example.com"]);
    expect(optOutCandidates("WWW.Example.com.")).toEqual(["example.com"]);
  });

  it("does not match a different domain that only ends the same way", () => {
    expect(optOutCandidates("notexample.com")).not.toContain("example.com");
  });
});
