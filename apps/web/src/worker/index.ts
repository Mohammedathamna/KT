import * as Sentry from "@sentry/node";
import { Queue, Worker } from "bullmq";
import { getDb } from "@/lib/db";
import { getServerEnv } from "@/lib/env";
import { logger, setErrorReporter } from "@/lib/logger";
import { queueNames } from "@/lib/queues";
import { createRedisConnection } from "@/lib/redis";
import { sentryPrivacyOptions } from "@/lib/sentry";
import { sweepAssessments } from "@/modules/assessments/jobs";
import { processNotificationJob } from "@/modules/notifications";
import { processReportJob, sweepReports } from "@/modules/reports/jobs";
import { startTicking, tick } from "./maintenance";

/**
 * Web app background worker (BullMQ): emails to the team (M3, decision 0011) and AI reports,
 * writing and sending them (M5, decision 0013). Every minute it also runs the assessment sweep
 * (M4, decision 0012) and the report sweep, and checks its queues (decision 0018).
 */

const log = logger.child({ component: "worker" });

async function main(): Promise<void> {
  const env = getServerEnv();
  if (env.SENTRY_DSN) {
    Sentry.init({ dsn: env.SENTRY_DSN, environment: env.APP_ENV, ...sentryPrivacyOptions });
    setErrorReporter((error) => void Sentry.captureException(error));
  }

  const connection = createRedisConnection({ forWorker: true });
  const monitorConnection = createRedisConnection();
  for (const each of [connection, monitorConnection]) {
    each.on("error", (error) => log.warn({ err: error }, "redis connection problem"));
  }

  const notificationWorker = new Worker(queueNames.notifications, processNotificationJob, {
    connection,
    concurrency: 2,
  });

  // Report writing calls the AI service: two at a time keeps cost and rate limits predictable.
  const reportWorker = new Worker(queueNames.reports, processReportJob, { connection, concurrency: 2 });

  for (const each of [notificationWorker, reportWorker]) {
    // Logged errors reach Sentry through the logger (lib/logger.ts).
    each.on("failed", (job, error) => log.error({ jobId: job?.id, jobName: job?.name, err: error }, "job failed"));
    each.on("stalled", (jobId) => log.warn({ jobId, queue: each.name }, "job stalled; it will run again"));
    each.on("error", (error) => log.warn({ err: error, queue: each.name }, "queue worker problem"));
  }

  const monitored = [queueNames.notifications, queueNames.reports].map((name) => new Queue(name, { connection: monitorConnection }));
  for (const queue of monitored) queue.on("error", () => undefined); // Reported by the tick's Redis check.

  const stopTicking = startTicking(
    () =>
      tick({
        log,
        checks: [
          { name: "database", run: () => getDb().$queryRaw`SELECT 1` },
          { name: "redis", run: () => monitorConnection.ping() },
        ],
        sweeps: [
          { name: "assessments", run: () => sweepAssessments() },
          { name: "reports", run: () => sweepReports() },
        ],
        queues: monitored.map((queue) => ({
          name: queue.name,
          oldestWaiting: async () => (await queue.getWaiting(0, 0))[0]?.timestamp ?? null,
        })),
      }),
    60_000,
  );

  log.info(
    { queues: [queueNames.notifications, queueNames.reports], reportWriter: env.ANTHROPIC_API_KEY ? env.AI_MODEL : "template" },
    "worker started",
  );

  const shutdown = async (signal: string): Promise<void> => {
    log.info({ signal }, "worker shutting down");
    await stopTicking();
    await notificationWorker.close();
    await reportWorker.close();
    for (const queue of monitored) await queue.close();
    await connection.quit();
    await monitorConnection.quit();
    process.exit(0);
  };
  process.once("SIGTERM", () => void shutdown("SIGTERM"));
  process.once("SIGINT", () => void shutdown("SIGINT"));
}

main().catch((error: unknown) => {
  log.fatal({ err: error }, "worker failed to start");
  process.exit(1);
});
