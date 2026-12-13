import { Redis } from "ioredis";
import { getServerEnv } from "./env";

/**
 * Creates a Redis connection for the web app (BullMQ queues, rate limits).
 * BullMQ workers require maxRetriesPerRequest: null.
 */
export function createRedisConnection(options: { forWorker?: boolean } = {}): Redis {
  return new Redis(getServerEnv().REDIS_URL, {
    maxRetriesPerRequest: options.forWorker ? null : 3,
    enableReadyCheck: true,
    lazyConnect: false,
  });
}

const globalForRedis = globalThis as unknown as { redis?: Redis };

/** Shared connection of the web server process (rate limits, queue producers). */
export function getRedis(): Redis {
  globalForRedis.redis ??= createRedisConnection();
  return globalForRedis.redis;
}
