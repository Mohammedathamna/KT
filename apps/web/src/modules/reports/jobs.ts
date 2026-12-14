import type { Job } from "bullmq";
import { type ReportJobData, reportJobs } from "@/lib/report-jobs";
import { generateReport, sendReport } from "./service";

/**
 * Background job entry of the reports module, for the web worker only (no UI exports).
 * Throwing makes BullMQ retry the job (lib/report-jobs.ts sets the attempts).
 */
export async function processReportJob(job: Pick<Job, "name" | "data" | "id" | "attemptsMade" | "opts">): Promise<string> {
  const data = job.data as ReportJobData;
  if (job.name === reportJobs.generate) {
    const lastTry = job.attemptsMade + 1 >= (job.opts.attempts ?? 1);
    return generateReport(data.assessmentId, { ...(data.actorId ? { actorId: data.actorId } : {}), lastTry });
  }
  if (job.name === reportJobs.send) return sendReport(data.assessmentId);
  throw new Error(`Unknown report job: ${job.name}`);
}
