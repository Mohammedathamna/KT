import { createHash } from "node:crypto";

/** The per-account sign-in counter: keyed by a hash so Redis never holds email addresses. */
export function signInAccountRateLimitKey(email: string): string {
  return `signin:account:${createHash("sha256").update(email.trim().toLowerCase()).digest("hex").slice(0, 32)}`;
}
