import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * Pure rules of the assessments module (decision 0012). No database, no network.
 */

export { HONEYPOT_FIELD } from "./form-fields";

export const assessmentStatuses = ["QUEUED", "RUNNING", "SCORED", "REPORTING", "COMPLETED", "FAILED", "CANCELLED"] as const;
/** Scored categories first; security and technology observations last (never scored). */
export const findingCategories = ["PERFORMANCE", "SEO", "ACCESSIBILITY", "MOBILE", "TECHNICAL_QUALITY", "SECURITY", "TECHNOLOGY"] as const;
export const ASSESSMENTS_PAGE_SIZE = 25;
/** A public assessment of the same address within this window reuses the stored result. */
export const REUSE_WINDOW_MS = 24 * 60 * 60 * 1000;
/** A scan whose visitor never asked for the report is deleted after this long (decision 0017). */
export const UNCLAIMED_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;
/** Callback signatures older than this are refused (ARCHITECTURE.md 5.5). */
export const SIGNATURE_MAX_AGE_SECONDS = 300;
/** No result after this long: ask the assessment service (fallback polling). */
export const POLL_AFTER_MS = 3 * 60 * 1000;
/** No result after this long: the assessment is marked FAILED with TIMEOUT. */
export const GIVE_UP_AFTER_MS = 30 * 60 * 1000;

export type UrlProblem = "invalid" | "scheme" | "port" | "credentials" | "ip" | "internal";

const BLOCKED_SUFFIXES = [".localhost", ".local", ".internal", ".intranet", ".lan", ".home", ".corp", ".arpa", ".test", ".example", ".invalid", ".onion"];
const NUMERIC_HOST = /^(0x[0-9a-f]+|[0-9]+)(\.(0x[0-9a-f]+|[0-9]+))*\.?$/i;

/**
 * First check of a website address typed on the form: the same rules as the assessment
 * service's URL guard (SECURITY.md 3.1), without DNS. The service checks everything again,
 * including every DNS address, before any request.
 */
export function normalizePublicUrl(raw: string): { ok: true; url: string; host: string } | { ok: false; problem: UrlProblem } {
  let text = raw.trim();
  if (!text || text.length > 2048 || /[\u0000- ]/.test(text)) return { ok: false, problem: "invalid" };
  if (!text.includes("://")) {
    if (/^[a-z][a-z0-9+.-]*:/i.test(text) && !/^[^:/]+:\d+/.test(text)) return { ok: false, problem: "scheme" };
    text = `https://${text}`;
  }
  let parsed: URL;
  try {
    parsed = new URL(text);
  } catch {
    return { ok: false, problem: "invalid" };
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return { ok: false, problem: "scheme" };
  if (parsed.username || parsed.password) return { ok: false, problem: "credentials" };
  if (parsed.port) return { ok: false, problem: "port" };

  // WHATWG URL parsing turns odd IPv4 notations into dotted form and wraps IPv6 in brackets.
  const host = parsed.hostname.replace(/\.$/, "").toLowerCase();
  if (host.startsWith("[") || NUMERIC_HOST.test(host) || /^\d+\.\d+\.\d+\.\d+$/.test(host)) return { ok: false, problem: "ip" };
  if (host === "localhost" || BLOCKED_SUFFIXES.some((suffix) => host.endsWith(suffix))) return { ok: false, problem: "internal" };
  const labels = host.split(".");
  if (labels.length < 2 || labels.some((label) => !/^(?!-)[a-z0-9-]{1,63}(?<!-)$/.test(label)) || /^\d+$/.test(labels.at(-1) ?? "")) {
    return { ok: false, problem: "invalid" };
  }
  parsed.hash = "";
  parsed.hostname = host;
  return { ok: true, url: parsed.toString(), host };
}

/**
 * Host opt-out list (SECURITY.md section 4). A website owner's request covers the host and its
 * subdomains; "www." is ignored, so example.com and www.example.com are the same entry.
 */
export function withoutWww(host: string): string {
  return host.startsWith("www.") ? host.slice(4) : host;
}

/** Normalizes what the team types (an address or a bare host) into the stored host. */
export function optOutHost(raw: string): { ok: true; host: string } | { ok: false; problem: UrlProblem } {
  const normalized = normalizePublicUrl(raw);
  return normalized.ok ? { ok: true, host: withoutWww(normalized.host) } : normalized;
}

/** Stored hosts that would cover this host: itself and each parent domain. */
export function optOutCandidates(host: string): string[] {
  const labels = withoutWww(host.toLowerCase().replace(/\.$/, "")).split(".");
  return labels.slice(0, -1).map((_, index) => labels.slice(index).join("."));
}

export { OPT_OUT_NOTE_MAX } from "./form-fields";

/** The random token in the visitor's status page address, and the hash that is stored. */
export function createAccessToken(): { token: string; hash: string } {
  const token = randomBytes(18).toString("base64url");
  return { token, hash: hashAccessToken(token) };
}

export function hashAccessToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** Tokens are 24 base64url characters; anything else is not looked up. */
export function isWellFormedAccessToken(value: string): boolean {
  return /^[A-Za-z0-9_-]{24}$/.test(value);
}

/**
 * Verifies the signature of a result callback (ARCHITECTURE.md 5.5):
 * `X-KT-Signature: v1=<hex HMAC-SHA256 of "{timestamp}.{body}">`, timestamp at most 5 minutes old.
 */
export function verifyCallbackSignature(input: {
  secret: string;
  timestamp: string | null;
  signature: string | null;
  body: string;
  nowSeconds: number;
}): boolean {
  const { secret, timestamp, signature, body, nowSeconds } = input;
  if (!timestamp || !signature || !/^\d{1,12}$/.test(timestamp) || !signature.startsWith("v1=")) return false;
  if (Math.abs(nowSeconds - Number(timestamp)) > SIGNATURE_MAX_AGE_SECONDS) return false;
  const expected = createHmac("sha256", secret).update(`${timestamp}.${body}`).digest();
  const provided = Buffer.from(signature.slice(3), "hex");
  return provided.length === expected.length && timingSafeEqual(provided, expected);
}

export function isFinished(status: string): boolean {
  return ["SCORED", "REPORTING", "COMPLETED", "FAILED", "CANCELLED"].includes(status);
}
