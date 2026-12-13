import type { Redis } from "ioredis";
import { logger } from "./logger";
import { getRedis } from "./redis";

/**
 * Fixed-window rate limits in Redis (docs/SECURITY.md section 4), shared by every web
 * process. The counter is incremented and its expiry set in one atomic script, so
 * concurrent requests cannot all pass a stale read.
 */

export interface RateLimitRule {
  /** Window length in seconds. */
  windowSeconds: number;
  /** Requests allowed in one window. */
  max: number;
}

export interface RateLimitResult {
  allowed: boolean;
  /** Seconds until the window ends (when not allowed). */
  retryAfterSeconds: number | null;
}

const CONSUME_SCRIPT = `
local count = redis.call("INCR", KEYS[1])
if count == 1 then
  redis.call("PEXPIRE", KEYS[1], ARGV[1])
end
return { count, redis.call("PTTL", KEYS[1]) }
`;

const log = logger.child({ component: "rate-limit" });

export async function consumeRateLimit(
  key: string,
  rule: RateLimitRule,
  redis: Pick<Redis, "eval"> = getRedis(),
): Promise<RateLimitResult> {
  try {
    const [count, ttlMs] = (await redis.eval(CONSUME_SCRIPT, 1, `rl:${key}`, String(rule.windowSeconds * 1000))) as [
      number,
      number,
    ];
    if (count <= rule.max) return { allowed: true, retryAfterSeconds: null };
    return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil(ttlMs / 1000)) };
  } catch (error) {
    // Fail open: an unavailable Redis must not lock the team out of the admin or block
    // every form. The error is logged (and reaches Sentry) so the outage is noticed.
    log.error({ err: error, key: key.split(":")[0] }, "rate limit check failed; request allowed");
    return { allowed: true, retryAfterSeconds: null };
  }
}

/** Initial limits (docs/SECURITY.md section 4). */
export const rateLimits = {
  publicFormPerIp: { windowSeconds: 60 * 60, max: 10 },
  /** Public assessment form (decision 0012): each one costs PageSpeed quota. */
  assessmentPerIpHour: { windowSeconds: 60 * 60, max: 5 },
  assessmentPerIpDay: { windowSeconds: 24 * 60 * 60, max: 20 },
  assessmentPerEmailDay: { windowSeconds: 24 * 60 * 60, max: 3 },
  signInPerIp: { windowSeconds: 15 * 60, max: 5 },
  signInPerAccount: { windowSeconds: 15 * 60, max: 5 },
} as const satisfies Record<string, RateLimitRule>;
