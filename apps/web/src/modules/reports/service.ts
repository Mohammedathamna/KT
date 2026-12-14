import { getServerEnv } from "@/lib/env";
import { logger } from "@/lib/logger";
import { reportReadyEmail, sendEmail } from "@/modules/notifications";
import { writeWithClaude, WriterError } from "./claude-writer";
import {
  createShareLink,
  findRecipient,
  findSharedReport,
  loadReportSource,
  markFailed,
  markSent,
  saveDraft,
  startGeneration,
} from "./repository";
import {
  buildModelInput,
  checkModelReport,
  createShareToken,
  hashShareToken,
  isWellFormedShareToken,
  linkExpiry,
  PROMPT_VERSION,
} from "./rules";
import { reportContentSchema } from "./schemas";
import { writeWithTemplate } from "./template-writer";

/** Reports business logic (decision 0013). No React, no HTTP framework. */

const log = logger.child({ component: "reports" });
const MAX_ATTEMPTS = 2;

/**
 * Writes the report of one assessment (worker job). With an API key Claude writes it,
 * otherwise the template writer. A report failing the checks is retried once with the
 * problems named; then it is FAILED for the team to see. API errors are thrown, so the
 * queue retries the job later.
 */
export async function generateReport(assessmentId: string, options: { actorId?: string; lastTry?: boolean } = {}): Promise<"draft" | "failed" | "skipped"> {
  const source = await loadReportSource(assessmentId);
  if (!source) {
    log.info({ assessmentId }, "report skipped: no scored result");
    return "skipped";
  }
  const report = await startGeneration(assessmentId, source.locale);
  const regenerated = Boolean(options.actorId);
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
        log.warn({ reportId: report.id, attempt, reason: error.reason }, "report writer returned no usable report");
        continue;
      }
      // Network or API error after the SDK's own retries: let the queue retry, unless this was its last try.
      if (options.lastTry) await markFailed(report.id, "the AI service was unavailable", usage);
      throw error;
    }
    usage.inputTokens += written.usage.inputTokens;
    usage.outputTokens += written.usage.outputTokens;

    const checked = checkModelReport(written.report, refs, measured);
    if (checked.ok) {
      await saveDraft(report.id, { content: checked.content, model: written.model, promptVersion: PROMPT_VERSION, usage, regenerated, actorId: options.actorId ?? null });
      log.info({ reportId: report.id, model: written.model, ...usage }, "report draft ready");
      return "draft";
    }
    problems = checked.problems;
    log.warn({ reportId: report.id, attempt, problems: problems.slice(0, 10) }, "report failed the checks");
  }

  await markFailed(report.id, `checks failed: ${problems.slice(0, 3).join("; ")}`, usage);
  return "failed";
}

/**
 * Sends an approved report (worker job): replaces any active link with a new one, emails it
 * to the lead's primary contact, then marks the report SENT and the assessment COMPLETED.
 */
export async function sendReport(assessmentId: string): Promise<"sent" | "skipped"> {
  const report = await findRecipient(assessmentId);
  const contact = report?.assessment.lead?.contacts[0];
  if (!report || report.status !== "APPROVED" || !contact) {
    log.warn({ assessmentId, status: report?.status, hasContact: Boolean(contact) }, "report not sent");
    return "skipped";
  }
  const env = getServerEnv();
  const now = new Date();
  const { token, hash } = createShareToken();
  await createShareLink(report.id, hash, now);
  const reportUrl = `${env.SITE_URL}/${report.locale}/reports/${token}`;
  const email = reportReadyEmail({
    locale: report.locale,
    name: contact.name,
    host: report.assessment.website.host,
    reportUrl,
    expiresAt: linkExpiry(now),
  });
  await sendEmail(contact.email, email);
  await markSent(report.id, assessmentId, report.assessment.lead?.id ?? null);
  log.info({ reportId: report.id }, "report sent");
  return "sent";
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
