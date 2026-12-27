import { describe, expect, it, vi } from "vitest";
import { signInAccountRateLimitKey } from "@/modules/identity/rate-limit-keys";
import { consumeRateLimit, LocalWindows, type RateLimitRule, rateLimits } from "./rate-limit";

const logged: unknown[][] = [];
vi.mock("./logger", () => {
  const fake = { child: () => fake, error: (...args: unknown[]) => void logged.push(args) };
  return { logger: fake };
});

type FakeRedis = { eval: ReturnType<typeof vi.fn> };
const using = (redis: FakeRedis, local = new LocalWindows()) => ({ redis: () => redis as never, local, timeoutMs: 20 });
const down: FakeRedis = { eval: vi.fn(async () => Promise.reject(Object.assign(new Error("closed"), { command: { args: ["203.0.113.9"] } }))) };
const hanging: FakeRedis = { eval: vi.fn(() => new Promise(() => undefined)) };

async function countAllowed(times: number, run: (i: number) => Promise<{ allowed: boolean }>): Promise<number> {
  const results = await Promise.all(Array.from({ length: times }, (_, i) => run(i)));
  return results.filter((result) => result.allowed).length;
}

describe("consumeRateLimit", () => {
  it("uses the shared counter while Redis answers", async () => {
    const local = new LocalWindows();
    const consume = vi.spyOn(local, "consume");
    const redis = { eval: vi.fn().mockResolvedValueOnce([5, 1000]).mockResolvedValueOnce([6, 90_500]) };
    expect(await consumeRateLimit("assessment:ip-hour:x", rateLimits.assessmentPerIpHour, using(redis, local))).toEqual({ allowed: true, retryAfterSeconds: null });
    expect(await consumeRateLimit("assessment:ip-hour:x", rateLimits.assessmentPerIpHour, using(redis, local))).toEqual({ allowed: false, retryAfterSeconds: 91 });
    expect(consume).not.toHaveBeenCalled();
  });

  it.each([["down", down], ["not answering", hanging]])("keeps the per-visitor limit when Redis is %s, also for concurrent requests", async (_, redis) => {
    const options = using(redis);
    expect(await countAllowed(20, () => consumeRateLimit("assessment:ip-hour:203.0.113.9", rateLimits.assessmentPerIpHour, options))).toBe(5);
  });

  it("caps anonymous work in total during an outage, whatever the number of addresses", async () => {
    const options = using(down);
    const allowed = await countAllowed(200, (i) => consumeRateLimit(`assessment:ip-hour:198.51.100.${i}`, rateLimits.assessmentPerIpHour, options));
    expect(allowed).toBe(rateLimits.assessmentPerIpHour.outage);
  });

  it("keeps sign-in possible in an outage: a flood from other addresses does not lock the team out", async () => {
    const options = using(down, new LocalWindows(50));
    expect(await countAllowed(500, (i) => consumeRateLimit(`signin:ip:10.${i}`, rateLimits.signInPerIp, options))).toBe(500);
    expect((await consumeRateLimit("signin:ip:team", rateLimits.signInPerIp, options)).allowed).toBe(true);
  });

  it("still slows down password guessing against one account in an outage", async () => {
    const options = using(down);
    const key = signInAccountRateLimitKey("owner@example.com");
    expect(await countAllowed(20, () => consumeRateLimit(key, rateLimits.signInPerAccount, options))).toBe(5);
  });

  it("logs the outage without the visitor's address", async () => {
    logged.length = 0;
    await consumeRateLimit("assessment:ip-hour:203.0.113.9", rateLimits.assessmentPerIpHour, using(down));
    expect(logged).toHaveLength(1);
    expect(JSON.stringify(logged)).toContain("assessment:ip-hour");
    expect(JSON.stringify(logged)).not.toContain("203.0.113.9");
  });
});

describe("LocalWindows", () => {
  const rule: RateLimitRule = { windowSeconds: 10, max: 1, outage: 100 };

  it("opens a new window after the old one ends", () => {
    const local = new LocalWindows();
    expect(local.consume("a:b:1", rule, 0).allowed).toBe(true);
    expect(local.consume("a:b:1", rule, 9000)).toEqual({ allowed: false, retryAfterSeconds: 1 });
    expect(local.consume("a:b:1", rule, 10_000).allowed).toBe(true);
  });

  it("does not grow without bound: anonymous requests are refused when it is full, until windows end", () => {
    const local = new LocalWindows(3);
    expect(local.consume("a:b:1", rule, 0).allowed).toBe(true); // Two entries: the key and the total.
    expect(local.consume("a:b:2", rule, 0).allowed).toBe(true);
    expect(local.consume("a:b:3", rule, 0).allowed).toBe(false);
    expect(local.consume("a:b:3", rule, 10_000).allowed).toBe(true);
  });
});
