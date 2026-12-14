/** Notifications module: emails to the team (M3) and later to customers (decision 0011). */
export { enqueueNewLeadNotification, type NewLeadJobData, notificationJobs } from "./queue";
export { processNotificationJob } from "./service";
export { sendEmail } from "./email";
export { type EmailContent, newLeadEmail, reportReadyEmail } from "./templates";
