/**
 * Names of the web app's BullMQ queues. The assessment service uses its own
 * Arq queue in a separate Redis instance; it never reads these.
 */
export const queueNames = {
  /** Internal maintenance jobs (heartbeat, cleanup). */
  system: "system",
} as const;

export type QueueName = (typeof queueNames)[keyof typeof queueNames];

export const jobNames = {
  heartbeat: "heartbeat",
} as const;
