import { Queue } from "bullmq";
import { logger } from "@/lib/logger";
import { queueNames } from "@/lib/queues";
import { getRedis } from "@/lib/redis";

/**
 * Notification jobs are sent by the worker (src/worker), so a public form never waits for
 * the mail server, and failed sends are retried. Job data holds identifiers and labels only.
 */

export const notificationJobs = {
  newLead: "new-lead",
} as const;

export interface NewLeadJobData {
  leadId: string;
  source: string;
  businessType: string;
  locale: string;
}

const log = logger.child({ component: "notifications" });
let queue: Queue | undefined;

function getQueue(): Queue {
  queue ??= new Queue(queueNames.notifications, { connection: getRedis() });
  return queue;
}

/**
 * Queues the team email for a new lead. A queue failure is logged but does not fail the
 * submission: the lead is already saved and visible in the admin.
 */
export async function enqueueNewLeadNotification(data: NewLeadJobData): Promise<void> {
  try {
    await getQueue().add(notificationJobs.newLead, data, {
      attempts: 5,
      backoff: { type: "exponential", delay: 30_000 },
      removeOnComplete: 1000,
      removeOnFail: 1000,
    });
  } catch (error) {
    log.error({ err: error, leadId: data.leadId }, "could not queue the new-lead email");
  }
}
