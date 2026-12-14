/**
 * Names of the web app's BullMQ queues. The assessment service uses its own
 * Arq queue in a separate Redis instance; it never reads these.
 */
export const queueNames = {
  /** Internal maintenance jobs (heartbeat, cleanup). */
  system: "system",
  /** Emails to the team and customers (notifications module, decision 0011). */
  notifications: "notifications",
  /** AI report generation and sending (reports module, decision 0013). */
  reports: "reports",
} as const;

export type QueueName = (typeof queueNames)[keyof typeof queueNames];

export const jobNames = {
  heartbeat: "heartbeat",
  /** Resends unsubmitted assessments, polls late results, times out stuck ones (decision 0012). */
  assessmentSweep: "assessment-sweep",
} as const;
