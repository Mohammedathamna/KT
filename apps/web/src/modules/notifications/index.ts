/** Notifications module: emails to the team (M3) and later to customers (decision 0011). */
export { enqueueNewLeadNotification, type NewLeadJobData, notificationJobs } from "./queue";
export { processNotificationJob } from "./service";
export { type EmailContent, newLeadEmail } from "./templates";
