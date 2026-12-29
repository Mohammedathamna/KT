import type { Redis } from "ioredis";
import { withTimeout } from "./health";
import { logger } from "./logger";
import { getRedis } from "./redis";

/**
 * Fixed-window rate limits in Redis (docs/SECURITY.md section 4), shared by every web
 * process. The counter is incremented and its expiry set in one atomic script, so
 * concurrent requests cannot all pass a stale read.
 *
 * When Redis is down or slow, each process counts for itself, so no limit disappears during an
 * outage. Every rule says how strict that is (`outage`), because the risks differ: anonymous
 * work that costs money is also capped in total, while signing in must stay possible.
 */

export interface RateLimitRule {
  /** Window length in seconds. */
  windowSeconds: number;
  /** Requests allowed in one window. */
  max: number;
  /**
   * While Redis is unavailable, `max` still applies per key, in this process. In addition:
   * - a number: all keys of the rule together get this many requests per window;
   * - "available": no total, and never refused for lack of memory. For sign-in, which Better
   *   Auth's account lockout protects as well: a flood must not lock the team out.
   */
  outage: number | "available";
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

/** A request must not hang while the connection to Redis is being re-established. */
const REDIS_TIMEOUT_MS = 1000;
/** Keys one process remembers during an outage (memory bound). */
const MAX_LOCAL_KEYS = 10_000;

const log = logger.child({ component: "rate-limit" });

function result(count: number, max: number, remainingMs: number): RateLimitResult {
  if (count <= max) return { allowed: true, retryAfterSeconds: null };
  return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil(remainingMs / 1000)) };
}

/** The same fixed windows in this process's memory, used only while Redis is unavailable. */
export class LocalWindows {
  private readonly windows = new Map<string, { count: number; endsAt: number }>();

  constructor(private readonly maxKeys = MAX_LOCAL_KEYS) {}

  consume(key: string, rule: RateLimitRule, now = Date.now()): RateLimitResult {
    if (!this.windows.has(key) && this.windows.size >= this.maxKeys) {
      for (const [old, window] of this.windows) if (window.endsAt <= now) this.windows.delete(old);
      if (this.windows.size >= this.maxKeys) {
        return rule.outage === "available" ? { allowed: true, retryAfterSeconds: null } : { allowed: false, retryAfterSeconds: rule.windowSeconds };
      }
    }
    const own = this.count(key, rule, now);
    const perKey = result(own.count, rule.max, own.endsAt - now);
    if (!perKey.allowed || rule.outage === "available") return perKey;
    // Rules are told apart by their name in the key: "assessment:ip-hour:<ip>".
    const all = this.count(`total:${ruleName(key)}`, rule, now);
    return result(all.count, rule.outage, all.endsAt - now);
  }

  private count(key: string, rule: RateLimitRule, now: number): { count: number; endsAt: number } {
    let window = this.windows.get(key);
    if (!window || window.endsAt <= now) {
      window = { count: 0, endsAt: now + rule.windowSeconds * 1000 };
      this.windows.set(key, window);
    }
    window.count += 1;
    return window;
  }
}

/** The key without its last part, which identifies a person (an address or an email hash). */
function ruleName(key: string): string {
  return key.split(":").slice(0, 2).join(":");
}

const localWindows = new LocalWindows();

export async function consumeRateLimit(
  key: string,
  rule: RateLimitRule,
  options: { redis?: () => Pick<Redis, "eval">; local?: LocalWindows; timeoutMs?: number } = {},
): Promise<RateLimitResult> {
  try {
    const redis = (options.redis ?? getRedis)();
    const [count, ttlMs] = (await withTimeout(
      redis.eval(CONSUME_SCRIPT, 1, `rl:${key}`, String(rule.windowSeconds * 1000)),
      options.timeoutMs ?? REDIS_TIMEOUT_MS,
      "rate limit",
    )) as [number, number];
    return result(count, rule.max, ttlMs);
  } catch (error) {
    // Only the rule's name and the error's class: a Redis error carries the command, and with it
    // the visitor's address.
    log.error({ rule: ruleName(key), reason: error instanceof Error ? error.name : "unknown" }, "rate limit store unavailable; counting in this process");
    return (options.local ?? localWindows).consume(key, rule);
  }
}

/** Limits and their behaviour in an outage (docs/SECURITY.md section 4, decision 0018). */
export const rateLimits = {
  publicFormPerIp: { windowSeconds: 60 * 60, max: 10, outage: 100 },
  /** Public assessment form (decision 0012): each one costs PageSpeed quota. */
  assessmentPerIpHour: { windowSeconds: 60 * 60, max: 5, outage: 30 },
  assessmentPerIpDay: { windowSeconds: 24 * 60 * 60, max: 20, outage: 200 },
  assessmentPerEmailDay: { windowSeconds: 24 * 60 * 60, max: 3, outage: 100 },
  signInPerIp: { windowSeconds: 15 * 60, max: 5, outage: "available" },
  signInPerAccount: { windowSeconds: 15 * 60, max: 5, outage: "available" },
} as const satisfies Record<string, RateLimitRule>;
