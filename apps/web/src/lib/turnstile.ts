import { getServerEnv } from "./env";
import { withTimeout } from "./health";
import { logger } from "./logger";

/**
 * Cloudflare Turnstile verification for public forms (decision 0011). When no keys are
 * configured (local development), verification is skipped and the honeypot and rate
 * limits remain. In production the keys are required (src/lib/env.ts).
 */

const VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const log = logger.child({ component: "turnstile" });

export function turnstileSiteKey(): string | undefined {
  return getServerEnv().TURNSTILE_SITE_KEY;
}

export async function verifyTurnstile(
  token: string | null,
  ip: string | null,
  fetcher: typeof fetch = fetch,
): Promise<boolean> {
  const secret = getServerEnv().TURNSTILE_SECRET_KEY;
  if (!secret) return true;
  if (!token || token.length > 2048) return false;

  const body = new URLSearchParams({ secret, response: token });
  if (ip) body.set("remoteip", ip);
  try {
    const response = await withTimeout(fetcher(VERIFY_URL, { method: "POST", body }), 5000, "turnstile");
    const result = (await response.json()) as { success?: boolean };
    return result.success === true;
  } catch (error) {
    // Fail closed: without a verdict the submission is refused and the visitor can retry.
    log.error({ err: error }, "turnstile verification failed");
    return false;
  }
}
