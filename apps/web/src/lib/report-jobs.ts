import { Queue } from "bullmq";
import { logger } from "./logger";
import { queueNames } from "./queues";
import { getRedis } from "./redis";

/**
 * Producer side of the `reports` queue (decision 0013). It lives in lib so the assessments
 * module can ask for a report without importing the reports module; the reports module's
 * worker entry consumes the jobs. Job data holds identifiers only.
 */

export const reportJobs = {
  generate: "generate-report",
  send: "send-report",
} as const;

export interface ReportJobData {
  assessmentId: string;
  /** The team member who asked for a regeneration (audit log); absent for automatic jobs. */
  actorId?: string;
}

const log = logger.child({ component: "report-jobs" });
let queue: Queue | undefined;

function getQueue(): Queue {
  queue ??= new Queue(queueNames.reports, { connection: getRedis() });
  return queue;
}

const retries = { attempts: 3, backoff: { type: "exponential", delay: 60_000 }, removeOnComplete: 1000, removeOnFail: 1000 } as const;

/**
 * Queues report generation. A queue failure is logged, not thrown: the result is already
 * stored and the team can start the report from the admin.
 */
export async function enqueueReportGeneration(assessmentId: string, options: { regenerate?: boolean; actorId?: string } = {}): Promise<void> {
  try {
    // One automatic job per assessment; a regeneration asked by the team gets its own ID.
    const jobId = options.regenerate ? `report-${assessmentId}-${Date.now()}` : `report-${assessmentId}`;
    const data: ReportJobData = options.actorId ? { assessmentId, actorId: options.actorId } : { assessmentId };
    await getQueue().add(reportJobs.generate, data, { ...retries, jobId });
  } catch (error) {
    log.error({ err: error, assessmentId }, "could not queue report generation");
  }
}

/** Queues the email with a new report link. Throws, so the team sees that sending did not start. */
export async function enqueueReportSending(assessmentId: string): Promise<void> {
  await getQueue().add(reportJobs.send, { assessmentId } satisfies ReportJobData, { ...retries, jobId: `send-${assessmentId}-${Date.now()}` });
}
