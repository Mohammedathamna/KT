import * as Sentry from "@sentry/node";
import { Queue, Worker } from "bullmq";
import { getServerEnv } from "@/lib/env";
import { logger } from "@/lib/logger";
import { jobNames, queueNames } from "@/lib/queues";
import { createRedisConnection } from "@/lib/redis";
import { sentryPrivacyOptions } from "@/lib/sentry";

/**
 * Web app background worker (BullMQ). Runs AI reports and emails from milestone M5.
 * In M0 it only proves the queue works with a heartbeat job every minute.
 */

const log = logger.child({ component: "worker" });

async function main(): Promise<void> {
  const env = getServerEnv();
  if (env.SENTRY_DSN) {
    Sentry.init({ dsn: env.SENTRY_DSN, environment: env.APP_ENV, ...sentryPrivacyOptions });
  }

  const connection = createRedisConnection({ forWorker: true });

  const systemQueue = new Queue(queueNames.system, { connection });
  await systemQueue.upsertJobScheduler(
    "heartbeat-every-minute",
    { every: 60_000 },
    { name: jobNames.heartbeat, opts: { removeOnComplete: 100, removeOnFail: 100 } },
  );

  const worker = new Worker(
    queueNames.system,
    async (job) => {
      if (job.name === jobNames.heartbeat) {
        log.debug({ jobId: job.id }, "heartbeat");
        return { ok: true };
      }
      throw new Error(`Unknown job: ${job.name}`);
    },
    { connection, concurrency: 1 },
  );

  worker.on("failed", (job, error) => {
    log.error({ jobId: job?.id, jobName: job?.name, err: error }, "job failed");
    Sentry.captureException(error);
  });

  log.info({ queues: [queueNames.system] }, "worker started");

  const shutdown = async (signal: string): Promise<void> => {
    log.info({ signal }, "worker shutting down");
    await worker.close();
    await systemQueue.close();
    await connection.quit();
    process.exit(0);
  };
  process.once("SIGTERM", () => void shutdown("SIGTERM"));
  process.once("SIGINT", () => void shutdown("SIGINT"));
}

main().catch((error: unknown) => {
  log.fatal({ err: error }, "worker failed to start");
  process.exit(1);
});
