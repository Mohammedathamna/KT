import type { Job } from "bullmq";
import { getServerEnv } from "@/lib/env";
import { logger } from "@/lib/logger";
import { sendEmail } from "./email";
import { type NewLeadJobData, notificationJobs } from "./queue";
import { newLeadEmail } from "./templates";

const log = logger.child({ component: "notifications" });

/** Runs one notification job in the worker. Throwing makes BullMQ retry it. */
export async function processNotificationJob(job: Pick<Job, "name" | "data" | "id">): Promise<void> {
  if (job.name !== notificationJobs.newLead) {
    throw new Error(`Unknown notification job: ${job.name}`);
  }
  const env = getServerEnv();
  if (!env.LEAD_NOTIFICATION_TO) {
    log.warn({ jobId: job.id }, "new-lead email skipped: LEAD_NOTIFICATION_TO is not set");
    return;
  }
  const data = job.data as NewLeadJobData;
  await sendEmail(env.LEAD_NOTIFICATION_TO, newLeadEmail({ ...data, siteUrl: env.SITE_URL }));
}
