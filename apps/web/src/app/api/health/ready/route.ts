import type { Redis } from "ioredis";
import { getDb } from "@/lib/db";
import { checkReadiness } from "@/lib/health";
import { logger } from "@/lib/logger";
import { createRedisConnection } from "@/lib/redis";

/**
 * Readiness: the app can reach PostgreSQL and Redis.
 * Returns 503 when a dependency is down. Error details go to the logs only.
 */
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

let redis: Redis | undefined;

function getRedis(): Redis {
  redis ??= createRedisConnection();
  return redis;
}

export async function GET(): Promise<Response> {
  const report = await checkReadiness(
    [
      {
        name: "database",
        run: async () => {
          await getDb().$queryRaw`SELECT 1`;
        },
      },
      {
        name: "redis",
        run: async () => {
          await getRedis().ping();
        },
      },
    ],
    {
      onError: (name, error) => logger.error({ check: name, err: error }, "readiness check failed"),
    },
  );

  return Response.json(report, {
    status: report.status === "ok" ? 200 : 503,
    headers: { "Cache-Control": "no-store" },
  });
}
