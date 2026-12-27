import { describe, expect, it, vi } from "vitest";
import { startTicking, STUCK_AFTER_MS, tick } from "./maintenance";

const quiet = () => ({ error: vi.fn(), debug: vi.fn() });
const ok = { run: async () => undefined };

describe("worker tick", () => {
  it("runs every sweep even when one fails, and marks the worker alive", async () => {
    const log = quiet();
    const second = vi.fn(async () => undefined);
    const alive = vi.fn(async () => undefined);
    const healthy = await tick({
      log,
      checks: [{ name: "database", ...ok }],
      sweeps: [{ name: "a", run: async () => Promise.reject(new Error("no")) }, { name: "b", run: second }],
      queues: [],
      alive,
    });
    expect(healthy).toBe(true);
    expect(second).toHaveBeenCalledOnce();
    expect(log.error).toHaveBeenCalledOnce();
    expect(alive).toHaveBeenCalledOnce();
  });

  it("still sweeps the database but is not alive when Redis is down", async () => {
    const sweep = vi.fn(async () => undefined);
    const alive = vi.fn(async () => undefined);
    const healthy = await tick({
      log: quiet(),
      checks: [{ name: "redis", run: async () => Promise.reject(new Error("down")) }],
      sweeps: [{ name: "reports", run: sweep }],
      queues: [],
      alive,
    });
    expect(healthy).toBe(false);
    expect(sweep).toHaveBeenCalledOnce();
    expect(alive).not.toHaveBeenCalled();
  });

  it("reports a queue whose oldest job waits too long", async () => {
    const log = quiet();
    const queue = (name: string, oldest: number | null) => ({ name, oldestWaiting: async () => oldest });
    await tick({ log, checks: [], sweeps: [], queues: [queue("stuck", 0), queue("busy", STUCK_AFTER_MS), queue("empty", null)], alive: ok.run, now: () => STUCK_AFTER_MS + 1 });
    expect(log.error.mock.calls).toEqual([[expect.objectContaining({ queue: "stuck" }), "queue is stuck"]]);
  });
});

describe("startTicking", () => {
  it("never runs twice at the same time", async () => {
    vi.useFakeTimers();
    let finish = () => {};
    const run = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)));
    const stop = startTicking(run, 1000);
    await vi.advanceTimersByTimeAsync(3500);
    expect(run).toHaveBeenCalledTimes(1);
    finish();
    await vi.advanceTimersByTimeAsync(1000);
    expect(run).toHaveBeenCalledTimes(2);
    finish();
    await stop();
    vi.useRealTimers();
  });
});
