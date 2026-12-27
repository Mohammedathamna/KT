import { type JobsOptions, Queue } from "bullmq";
import { withTimeout } from "./health";
import { logger } from "./logger";
import { queueNames } from "./queues";
import { getRedis } from "./redis";

/**
 * Producer side of the `reports` queue (decisions 0013 and 0018). It lives in lib so the
 * assessments module can ask for a report without importing the reports module; the reports
 * module's worker entry consumes the jobs. Job data holds identifiers only.
 *
 * A job only wakes a worker: what is to be done is saved in the database. A job that could not
 * be queued, or that Redis lost, is queued again by the report sweep (reports/service.ts).
 */

export const reportJobs = {
  generate: "generate-report",
  send: "send-report",
} as const;

export interface ReportJobData {
  assessmentId: string;
}

const log = logger.child({ component: "report-jobs" });
/** A web request must not wait for an unreachable Redis. */
const ENQUEUE_TIMEOUT_MS = 3000;
let queue: Queue | undefined;

function getQueue(): Queue {
  queue ??= new Queue(queueNames.reports, { connection: getRedis() });
  return queue;
}

/** Finished jobs are removed: their IDs must be free when the sweep queues the work again. */
const options = { attempts: 3, backoff: { type: "exponential", delay: 60_000 }, removeOnComplete: true, removeOnFail: true } satisfies JobsOptions;

/**
 * Queues one piece of report work. The job ID is the same for the same request, so queueing it
 * twice adds one job. False when the queue did not accept it: callers must not say "queued".
 */
export async function enqueueReportJob(
  kind: keyof typeof reportJobs,
  assessmentId: string,
  requestedAt: Date | null,
  target: () => Pick<Queue, "add"> = getQueue,
): Promise<boolean> {
  const jobId = `${kind}-${assessmentId}-${requestedAt ? requestedAt.getTime() : "first"}`;
  try {
    await withTimeout(target().add(reportJobs[kind], { assessmentId } satisfies ReportJobData, { ...options, jobId }), ENQUEUE_TIMEOUT_MS, "report queue");
    return true;
  } catch (error) {
    log.error({ err: error, assessmentId, kind }, "could not queue report work; the report sweep will try again");
    return false;
  }
}

/** The first report of an assessment. False when it was not queued; the sweep then finds it. */
export function enqueueReportGeneration(assessmentId: string): Promise<boolean> {
  return enqueueReportJob("generate", assessmentId, null);
}
