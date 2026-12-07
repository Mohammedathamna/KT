/**
 * Readiness checks for the web app. Each dependency check is injected so it
 * can be tested without a database or Redis.
 */

export type CheckStatus = "ok" | "error";

export interface DependencyCheck {
  name: string;
  run: () => Promise<void>;
}

export interface ReadinessReport {
  status: CheckStatus;
  checks: Record<string, { status: CheckStatus; durationMs: number }>;
}

export async function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${label} timed out after ${timeoutMs}ms`)), timeoutMs);
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Runs all checks in parallel. The report contains only names, statuses and
 * timings: error details stay in the server logs, never in the response.
 */
export async function checkReadiness(
  checks: DependencyCheck[],
  options: { timeoutMs?: number; onError?: (name: string, error: unknown) => void } = {},
): Promise<ReadinessReport> {
  const timeoutMs = options.timeoutMs ?? 2000;
  const entries = await Promise.all(
    checks.map(async (check) => {
      const started = performance.now();
      try {
        await withTimeout(check.run(), timeoutMs, check.name);
        return [check.name, { status: "ok" as const, durationMs: Math.round(performance.now() - started) }] as const;
      } catch (error) {
        options.onError?.(check.name, error);
        return [check.name, { status: "error" as const, durationMs: Math.round(performance.now() - started) }] as const;
      }
    }),
  );
  const results = Object.fromEntries(entries);
  const status: CheckStatus = entries.every(([, result]) => result.status === "ok") ? "ok" : "error";
  return { status, checks: results };
}
