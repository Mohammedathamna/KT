import { utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { withTimeout } from "@/lib/health";
import type { Logger } from "pino";

/**
 * The worker's minute tick. It is a timer in this process, not a repeating queue job: Redis
 * keeps no data across restarts, so a schedule stored there would silently disappear, and the
 * sweeps that repair lost jobs would stop with it (decision 0018).
 */

/** Touched after every healthy tick. The image's health check looks at its age. */
export const ALIVE_FILE = join(tmpdir(), "keep-track-worker-alive");
/** A job waiting this long means nobody is taking jobs from the queue. */
export const STUCK_AFTER_MS = 10 * 60 * 1000;
const CHECK_TIMEOUT_MS = 5000;

export interface MonitoredQueue {
  name: string;
  /** When the oldest waiting job was added; null for an empty queue. */
  oldestWaiting: () => Promise<number | null>;
}

export interface TickParts {
  log: Pick<Logger, "error" | "debug">;
  checks: { name: string; run: () => Promise<unknown> }[];
  sweeps: { name: string; run: () => Promise<unknown> }[];
  queues: MonitoredQueue[];
  alive?: () => Promise<void>;
  now?: () => number;
}

export async function touchAliveFile(path = ALIVE_FILE): Promise<void> {
  const now = new Date();
  await utimes(path, now, now).catch(() => writeFile(path, ""));
}

/** One tick. A failing part is logged and never stops the others. True when all dependencies answered. */
export async function tick(parts: TickParts): Promise<boolean> {
  const { log } = parts;
  let healthy = true;
  for (const check of parts.checks) {
    try {
      await withTimeout(Promise.resolve(check.run()), CHECK_TIMEOUT_MS, check.name);
    } catch (error) {
      healthy = false;
      log.error({ err: error, check: check.name }, "worker dependency unavailable");
    }
  }
  for (const sweep of parts.sweeps) {
    try {
      await sweep.run();
    } catch (error) {
      log.error({ err: error, sweep: sweep.name }, "sweep failed");
    }
  }
  if (healthy) {
    for (const queue of parts.queues) {
      try {
        const oldest = await withTimeout(queue.oldestWaiting(), CHECK_TIMEOUT_MS, queue.name);
        const waitedMs = oldest === null ? 0 : (parts.now ?? Date.now)() - oldest;
        if (waitedMs > STUCK_AFTER_MS) log.error({ queue: queue.name, waitedMinutes: Math.round(waitedMs / 60_000) }, "queue is stuck");
      } catch (error) {
        log.error({ err: error, queue: queue.name }, "could not check a queue");
      }
    }
    await (parts.alive ?? touchAliveFile)().catch((error: unknown) => log.error({ err: error }, "could not write the worker's health file"));
  }
  return healthy;
}

/** Runs `run` now and then every `everyMs`, never twice at the same time. Returns a stop function that waits for the current run. */
export function startTicking(run: () => Promise<unknown>, everyMs: number): () => Promise<void> {
  let current: Promise<unknown> | null = null;
  const start = () => {
    current ??= run().finally(() => {
      current = null;
    });
  };
  start();
  const timer = setInterval(start, everyMs);
  return async () => {
    clearInterval(timer);
    await current;
  };
}
