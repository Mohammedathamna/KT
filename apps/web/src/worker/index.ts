import * as Sentry from "@sentry/node";
import { Queue, Worker } from "bullmq";
import { getServerEnv } from "@/lib/env";
import { logger } from "@/lib/logger";
import { jobNames, queueNames } from "@/lib/queues";
import { createRedisConnection } from "@/lib/redis";
import { sentryPrivacyOptions } from "@/lib/sentry";
import { sweepAssessments } from "@/modules/assessments/jobs";
import { processReportJob } from "@/modules/reports/jobs";
import { processNotificationJob } from "@/modules/notifications";

/**
 * Web app background worker (BullMQ): a heartbeat job every minute (M0), emails to the
 * team (M3, decision 0011), the assessment sweep every minute (M4, decision 0012) and AI
 * reports: writing and sending them (M5, decision 0013).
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
  await systemQueue.upsertJobScheduler(
    "assessment-sweep-every-minute",
    { every: 60_000 },
    { name: jobNames.assessmentSweep, opts: { removeOnComplete: 100, removeOnFail: 100 } },
  );

  const worker = new Worker(
    queueNames.system,
    async (job) => {
      if (job.name === jobNames.heartbeat) {
        log.debug({ jobId: job.id }, "heartbeat");
        return { ok: true };
      }
      if (job.name === jobNames.assessmentSweep) return sweepAssessments();
      throw new Error(`Unknown job: ${job.name}`);
    },
    { connection, concurrency: 1 },
  );

  const notificationWorker = new Worker(queueNames.notifications, processNotificationJob, {
    connection,
    concurrency: 2,
  });

  // Report writing calls the AI service: two at a time keeps cost and rate limits predictable.
  const reportWorker = new Worker(queueNames.reports, processReportJob, { connection, concurrency: 2 });

  for (const each of [worker, notificationWorker, reportWorker]) {
    each.on("failed", (job, error) => {
      log.error({ jobId: job?.id, jobName: job?.name, err: error }, "job failed");
      Sentry.captureException(error);
    });
  }

  log.info(
    { queues: [queueNames.system, queueNames.notifications, queueNames.reports], reportWriter: env.ANTHROPIC_API_KEY ? env.AI_MODEL : "template" },
    "worker started",
  );

  const shutdown = async (signal: string): Promise<void> => {
    log.info({ signal }, "worker shutting down");
    await worker.close();
    await notificationWorker.close();
    await reportWorker.close();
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
