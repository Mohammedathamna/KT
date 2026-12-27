import { getServerEnv } from "@/lib/env";
import { logger } from "@/lib/logger";
import { enqueueReportJob } from "@/lib/report-jobs";
import { reportReadyEmail, sendEmail } from "@/modules/notifications";
import { writeWithClaude, WriterError } from "./claude-writer";
import {
  ensureReport,
  findRecipient,
  findSharedReport,
  findStrandedWork,
  findUnwrittenReports,
  findWork,
  type Lease,
  loadReportSource,
  markFailed,
  markQueued,
  markSent,
  releaseLease,
  renewLease,
  saveDraft,
  startDelivery,
  stopSending,
  takeLease,
} from "./repository";
import {
  buildModelInput,
  certainlyNotSent,
  checkModelReport,
  createShareToken,
  hashShareToken,
  isWellFormedShareToken,
  LEASE_MS,
  linkExpiry,
  MAX_WORK_ATTEMPTS,
  PROMPT_VERSION,
  type ReportSource,
  REQUEUE_AFTER_MS,
  UNWRITTEN_WINDOW_MS,
} from "./rules";
import { reportContentSchema } from "./schemas";
import { writeWithTemplate } from "./template-writer";

/** Reports business logic (decision 0013). No React, no HTTP framework. */

const log = logger.child({ component: "reports" });
const MAX_ATTEMPTS = 2;

/**
 * Keeps the lease alive while `work` runs. A lost lease is noticed when the result is stored:
 * only the holder's result counts.
 */
async function withLease<T>(lease: Lease, work: () => Promise<T>): Promise<T> {
  const timer = setInterval(() => {
    renewLease(lease, new Date(Date.now() + LEASE_MS)).catch((error: unknown) => log.warn({ err: error, reportId: lease.reportId }, "could not renew a report lease"));
  }, LEASE_MS / 5);
  try {
    return await work();
  } finally {
    clearInterval(timer);
  }
}

/**
 * Writes the report of one assessment (worker job). With an API key Claude writes it,
 * otherwise the template writer. A report failing the checks is retried once with the
 * problems named; then it is FAILED for the team to see. API errors are thrown, so the
 * queue retries the job later. A second job for the same report finds the lease taken, or no
 * work left, and does nothing.
 */
export async function generateReport(assessmentId: string, options: { lastTry?: boolean } = {}): Promise<"draft" | "failed" | "skipped"> {
  const source = await loadReportSource(assessmentId);
  if (!source) {
    log.info({ assessmentId }, "report skipped: no scored result");
    return "skipped";
  }
  await ensureReport(assessmentId, source.locale, new Date());
  const lease = await takeLease(assessmentId, "GENERATING", new Date(), LEASE_MS);
  if (!lease) {
    log.info({ assessmentId }, "report skipped: nothing to write, or another worker is writing it");
    return "skipped";
  }
  return withLease(lease, () => write(lease, source, options.lastTry ?? false));
}

async function write(lease: Lease, source: ReportSource, lastTry: boolean): Promise<"draft" | "failed" | "skipped"> {
  const { reportId } = lease;
  const { data, refs } = buildModelInput(source);
  const measured = source.categories.filter((entry) => entry.status === "MEASURED").map((entry) => entry.category);
  const env = getServerEnv();
  const usage = { inputTokens: 0, outputTokens: 0, attempts: 0 };
  let problems: string[] = [];

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    usage.attempts = attempt;
    let written;
    try {
      written = env.ANTHROPIC_API_KEY
        ? await writeWithClaude({ apiKey: env.ANTHROPIC_API_KEY, model: env.AI_MODEL, data, previousProblems: problems })
        : { report: writeWithTemplate(source), model: "template", usage: { inputTokens: 0, outputTokens: 0 } };
    } catch (error) {
      if (error instanceof WriterError) {
        usage.inputTokens += error.usage.inputTokens;
        usage.outputTokens += error.usage.outputTokens;
        problems = [`the response could not be used (${error.reason})`];
        log.warn({ reportId, attempt, reason: error.reason }, "report writer returned no usable report");
        continue;
      }
      // Network or API error after the SDK's own retries: let the queue retry, unless this was its last try.
      log.warn({ reportId, ...usage }, "the AI service was unavailable");
      if (lastTry) await markFailed(reportId, lease.token, "the AI service was unavailable", usage);
      else await releaseLease(lease);
      throw error;
    }
    usage.inputTokens += written.usage.inputTokens;
    usage.outputTokens += written.usage.outputTokens;

    const checked = checkModelReport(written.report, refs, measured);
    if (checked.ok) {
      const saved = await saveDraft(lease, {
        content: checked.content,
        model: written.model,
        promptVersion: PROMPT_VERSION,
        usage,
        regenerated: lease.requestedById !== null,
        actorId: lease.requestedById,
      });
      log.info({ reportId, model: written.model, saved, ...usage }, saved ? "report draft ready" : "report draft dropped: the work was taken over");
      return saved ? "draft" : "skipped";
    }
    problems = checked.problems;
    log.warn({ reportId, attempt, problems: problems.slice(0, 10) }, "report failed the checks");
  }

  await markFailed(reportId, lease.token, `checks failed: ${problems.slice(0, 3).join("; ")}`, usage);
  return "failed";
}

/**
 * Sends an approved report (worker job): replaces any active link with a new one, emails it
 * to the lead's primary contact, then marks the report SENT and the assessment COMPLETED.
 *
 * Email cannot be part of a database transaction, so delivery is noted before it starts. A
 * refused email is tried again; when nobody can tell whether it went out, the team decides.
 */
export async function sendReport(assessmentId: string): Promise<"sent" | "skipped" | "stopped"> {
  const lease = await takeLease(assessmentId, "APPROVED", new Date(), LEASE_MS);
  if (!lease) {
    log.info({ assessmentId }, "report not sent: nothing to send, or another worker is sending it");
    return "skipped";
  }
  return withLease(lease, () => deliver(lease, assessmentId));
}

async function deliver(lease: Lease, assessmentId: string): Promise<"sent" | "skipped" | "stopped"> {
  const { reportId } = lease;
  const report = await findRecipient(assessmentId);
  const contact = report?.assessment.lead?.contacts[0];
  if (!report || !contact) {
    await stopSending(reportId, "no_contact", lease.token);
    log.error({ reportId }, "report not sent: the lead has no primary contact");
    return "stopped";
  }
  const env = getServerEnv();
  const now = new Date();
  const { token, hash } = createShareToken();
  if (!(await startDelivery(lease, hash, now))) return "skipped";
  const reportUrl = `${env.SITE_URL}/${report.locale}/reports/${token}`;
  const email = reportReadyEmail({
    locale: report.locale,
    name: contact.name,
    host: report.assessment.website.host,
    reportUrl,
    expiresAt: linkExpiry(now),
  });
  try {
    await sendEmail(contact.email, email);
  } catch (error) {
    if (certainlyNotSent(error)) {
      if (lease.attempts >= MAX_WORK_ATTEMPTS) {
        await stopSending(reportId, "email_failed", lease.token);
        log.error({ reportId }, "report not sent: the email was refused too many times");
        return "stopped";
      }
      await releaseLease(lease);
      throw error;
    }
    await stopSending(reportId, "email_uncertain", lease.token);
    log.error({ reportId }, "the report email may or may not have been sent; the team must check");
    return "stopped";
  }
  await withRetries(() => markSent(lease, assessmentId, report.assessment.lead?.id ?? null));
  log.info({ reportId }, "report sent");
  return "sent";
}

/** The email is out: a short database problem must not make it look unsent. */
async function withRetries(work: () => Promise<void>, delays = [500, 2000, 5000]): Promise<void> {
  for (const delay of delays) {
    try {
      return await work();
    } catch (error) {
      log.warn({ err: error }, "could not save a sent report; trying again");
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
  return work();
}

/** Hands saved work to the queue. False when the queue did not accept it (the sweep tries again). */
export async function queueWork(reportId: string): Promise<boolean> {
  const work = await findWork(reportId);
  if (!work?.workRequestedAt) return false;
  const queued = await enqueueReportJob(work.status === "APPROVED" ? "send" : "generate", work.assessmentId, work.workRequestedAt);
  if (queued) await markQueued(reportId, work.workRequestedAt, new Date());
  return queued;
}

/**
 * Runs every minute in the web worker: queues report work that has no job, for example because
 * Redis was unavailable when it was asked for, lost its data, or a worker died (decision 0018).
 */
export async function sweepReports(now = new Date()): Promise<{ queued: number; stopped: number }> {
  const counts = { queued: 0, stopped: 0 };
  for (const assessment of await findUnwrittenReports(new Date(now.getTime() - UNWRITTEN_WINDOW_MS))) {
    await ensureReport(assessment.id, assessment.locale, now);
  }
  for (const work of await findStrandedWork(now, new Date(now.getTime() - REQUEUE_AFTER_MS))) {
    if (work.deliveryStartedAt) {
      if (await stopSending(work.id, "email_uncertain", work.leaseToken)) {
        counts.stopped += 1;
        log.error({ reportId: work.id }, "the report email may or may not have been sent; the team must check");
      }
    } else if (work.workAttempts >= MAX_WORK_ATTEMPTS) {
      const stopped =
        work.status === "APPROVED"
          ? await stopSending(work.id, "email_failed", work.leaseToken)
          : await markFailed(work.id, work.leaseToken, "writing was interrupted too many times");
      if (stopped) {
        counts.stopped += 1;
        log.error({ reportId: work.id, status: work.status }, "report work given up; the team must check");
      }
    } else if (await queueWork(work.id)) {
      counts.queued += 1;
    } else {
      break; // The queue is unavailable: try again next minute.
    }
  }
  if (counts.queued || counts.stopped) log.info(counts, "report sweep");
  return counts;
}

/** The visitor's report by link token; null for an unknown, revoked or expired link. */
export async function getSharedReport(token: string) {
  if (!isWellFormedShareToken(token)) return null;
  const found = await findSharedReport(hashShareToken(token), new Date());
  if (!found) return null;
  const content = reportContentSchema.safeParse(found.content);
  return content.success ? { ...found, content: content.data } : null;
}

export type SharedReport = NonNullable<Awaited<ReturnType<typeof getSharedReport>>>;
