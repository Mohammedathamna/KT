import { createHash } from "node:crypto";
import { getServerEnv } from "@/lib/env";
import { logger } from "@/lib/logger";
import { enqueueReportGeneration } from "@/lib/report-jobs";
import { consumeRateLimit, rateLimits } from "@/lib/rate-limit";
import type { RequestContext } from "@/lib/request-context";
import { verifyTurnstile } from "@/lib/turnstile";
import { enqueueNewLeadNotification } from "@/modules/notifications";
import { checkUrlWithEngine, EngineUnavailableError, engineStatus, submitToEngine } from "./engine-client";
import {
  createPublicAssessment,
  findAwaitingResult,
  findPublicAssessment,
  findReusableAssessment,
  findUnsubmitted,
  markPolled,
  markFailed,
  markNotSubmitted,
  markSubmitted,
  storeResult,
} from "./repository";
import {
  createAccessToken,
  GIVE_UP_AFTER_MS,
  hashAccessToken,
  HONEYPOT_FIELD,
  isWellFormedAccessToken,
  normalizePublicUrl,
  POLL_AFTER_MS,
  REUSE_WINDOW_MS,
  type UrlProblem,
  verifyCallbackSignature,
} from "./rules";
import {
  type AssessmentFormField,
  assessmentFormSchema,
  assessmentResultSchema,
} from "./schemas";
import { findOptOutFor } from "./opt-out-repository";

/** Assessments business logic (no React, no HTTP framework). Decision 0012. */

const log = logger.child({ component: "assessments" });

export type AssessmentFormResult =
  | { status: "created"; token: string; locale: "en" | "ar" }
  | { status: "invalid"; fields: AssessmentFormField[] }
  | { status: "url-refused"; problem: UrlProblem | "unresolvable" | "optedOut" }
  | { status: "rate-limited" }
  | { status: "bot-check-failed" }
  | { status: "error" };

/** Handles a submission of the public form at /assessment. */
export async function submitAssessmentForm(
  values: Record<string, FormDataEntryValue | null>,
  context: RequestContext,
): Promise<AssessmentFormResult> {
  const honeypot = values[HONEYPOT_FIELD];
  if (typeof honeypot === "string" && honeypot.trim() !== "") {
    log.info("assessment form submission dropped by the honeypot");
    return { status: "bot-check-failed" };
  }

  const ip = context.ip ?? "unknown";
  for (const [key, rule] of [
    [`assessment:ip-hour:${ip}`, rateLimits.assessmentPerIpHour],
    [`assessment:ip-day:${ip}`, rateLimits.assessmentPerIpDay],
  ] as const) {
    if (!(await consumeRateLimit(key, rule)).allowed) return { status: "rate-limited" };
  }

  const token = values["cf-turnstile-response"];
  if (!(await verifyTurnstile(typeof token === "string" ? token : null, context.ip))) return { status: "bot-check-failed" };

  const parsed = assessmentFormSchema.safeParse(values);
  if (!parsed.success) {
    const fields = [...new Set(parsed.error.issues.map((issue) => String(issue.path[0]) as AssessmentFormField))];
    return { status: "invalid", fields };
  }
  const input = parsed.data;

  const normalized = normalizePublicUrl(input.url);
  if (!normalized.ok) return { status: "url-refused", problem: normalized.problem };
  // The owner asked us not to assess this website (SECURITY.md section 4).
  if (await findOptOutFor(normalized.host)) {
    log.info("assessment request refused: the website is on the opt-out list");
    return { status: "url-refused", problem: "optedOut" };
  }

  // DNS check by the assessment service (every address must be public). When the service
  // is unreachable the form still succeeds: the worker checks the address again before any request.
  try {
    const check = await checkUrlWithEngine(normalized.url);
    if (check && !check.ok) {
      const problem = check.code === "DNS_NO_ADDRESS" ? "unresolvable" : "internal";
      log.info({ code: check.code }, "assessment address refused by the URL check");
      return { status: "url-refused", problem };
    }
  } catch (error) {
    if (!(error instanceof EngineUnavailableError)) throw error;
    log.warn({ status: error.status }, "URL check skipped: assessment service unavailable");
  }

  // Counted only for an address that passed the checks, so correcting a typo does not use up
  // the email's daily limit. The hash keeps the address out of Redis.
  const emailKey = createHash("sha256").update(input.email).digest("hex").slice(0, 32);
  if (!(await consumeRateLimit(`assessment:email-day:${emailKey}`, rateLimits.assessmentPerEmailDay)).allowed) {
    return { status: "rate-limited" };
  }

  try {
    const reuse = await findReusableAssessment(normalized.url, new Date(Date.now() - REUSE_WINDOW_MS));
    const access = createAccessToken();
    const { lead, assessment } = await createPublicAssessment({
      input,
      normalizedUrl: normalized.url,
      host: normalized.host,
      accessTokenHash: access.hash,
      reuse,
      context,
    });
    log.info({ leadId: lead.id, assessmentId: assessment.id, reused: Boolean(reuse) }, "assessment requested");

    if (reuse) {
      // A copied result gets its own report: the report belongs to this lead's assessment.
      await enqueueReportGeneration(assessment.id);
    } else {
      await submit({ id: assessment.id, locale: input.reportLocale, use: "PUBLIC", website: { normalizedUrl: normalized.url } });
    }
    await enqueueNewLeadNotification({ leadId: lead.id, source: lead.source, businessType: lead.businessType, locale: lead.locale });
    return { status: "created", token: access.token, locale: input.locale };
  } catch (error) {
    log.error({ err: error }, "could not save an assessment request");
    return { status: "error" };
  }
}

interface Submittable {
  id: string;
  locale: "en" | "ar";
  use: "PUBLIC" | "STAFF";
  website: { normalizedUrl: string };
}

type SubmitOutcome = "accepted" | "refused" | "unavailable";

/** Sends a job to the assessment service. A failure is logged; the worker sends it again. */
async function submit(assessment: Submittable): Promise<SubmitOutcome> {
  try {
    // Checked again right before the job is sent: an entry may have been added since the request.
    if (await findOptOutFor(new URL(assessment.website.normalizedUrl).hostname)) {
      await markFailed(assessment.id, "OPTED_OUT");
      log.info({ assessmentId: assessment.id }, "assessment stopped: the website is on the opt-out list");
      return "refused";
    }
    const outcome = await submitToEngine({
      assessment_id: assessment.id,
      url: assessment.website.normalizedUrl,
      locale: assessment.locale,
      use: assessment.use === "STAFF" ? "staff" : "public",
    });
    if (outcome === "accepted") {
      await markSubmitted(assessment.id);
      return "accepted";
    }
    log.error({ assessmentId: assessment.id }, "assessment service refused the job");
    return "refused";
  } catch (error) {
    log.warn({ assessmentId: assessment.id, err: error }, "assessment not submitted yet; the worker will retry");
    return "unavailable";
  }
}

/** The visitor's status page. Null for an unknown or malformed token. */
export async function getPublicAssessment(token: string) {
  if (!isWellFormedAccessToken(token)) return null;
  return findPublicAssessment(hashAccessToken(token));
}

export type PublicAssessment = NonNullable<Awaited<ReturnType<typeof getPublicAssessment>>>;

export type CallbackOutcome = { status: 200 | 400 | 401 | 404; body: { ok: boolean; result?: string } };

/**
 * Result callback from the assessment service: signature first (raw body), then the schema.
 * The same result delivered twice is accepted and changes nothing.
 */
export async function receiveAssessmentResult(input: {
  assessmentId: string;
  body: string;
  timestamp: string | null;
  signature: string | null;
}): Promise<CallbackOutcome> {
  const { ASSESSMENT_CALLBACK_SECRET } = getServerEnv();
  const valid = verifyCallbackSignature({
    secret: ASSESSMENT_CALLBACK_SECRET,
    timestamp: input.timestamp,
    signature: input.signature,
    body: input.body,
    nowSeconds: Math.floor(Date.now() / 1000),
  });
  if (!valid) {
    log.warn({ assessmentId: input.assessmentId }, "assessment callback with an invalid signature refused");
    return { status: 401, body: { ok: false } };
  }

  let json: unknown;
  try {
    json = JSON.parse(input.body);
  } catch {
    return { status: 400, body: { ok: false } };
  }
  const parsed = assessmentResultSchema.safeParse(json);
  if (!parsed.success || parsed.data.assessment_id !== input.assessmentId) {
    log.error({ assessmentId: input.assessmentId, issues: parsed.error?.issues.slice(0, 5) }, "assessment callback body refused");
    return { status: 400, body: { ok: false } };
  }

  const outcome = await storeResult(parsed.data);
  if (outcome === "stored" && parsed.data.status === "SCORED") await enqueueReportGeneration(input.assessmentId);
  if (outcome === "not-found") return { status: 404, body: { ok: false } };
  log.info({ assessmentId: input.assessmentId, outcome, status: parsed.data.status }, "assessment result received");
  return { status: 200, body: { ok: true, result: outcome } };
}

/**
 * Runs every minute in the web worker: sends jobs the service never accepted, asks the
 * service about results that are late (in case a callback was lost), and gives up after 30 minutes.
 * A result the service still has is always stored before the time limit is applied.
 */
export async function sweepAssessments(now = new Date()): Promise<{ submitted: number; polled: number; timedOut: number }> {
  const counts = { submitted: 0, polled: 0, timedOut: 0 };
  const expired = (queuedAt: Date) => now.getTime() - queuedAt.getTime() > GIVE_UP_AFTER_MS;

  for (const assessment of await findUnsubmitted(new Date(now.getTime() - 60_000))) {
    if (expired(assessment.queuedAt)) {
      if (await markFailed(assessment.id, "TIMEOUT")) counts.timedOut += 1;
      continue;
    }
    const outcome = await submit(assessment);
    if (outcome === "accepted") counts.submitted += 1;
    if (outcome === "unavailable") break; // The service is down: try again next minute.
  }

  const late = await findAwaitingResult(new Date(now.getTime() - POLL_AFTER_MS), new Date(now.getTime() - 60_000));
  for (const assessment of late) {
    let status;
    try {
      status = await engineStatus(assessment.id);
    } catch {
      break; // The service is down: try again next minute.
    }
    counts.polled += 1;
    const parsed = status?.result ? assessmentResultSchema.safeParse(status.result) : null;
    if (parsed?.success) {
      if ((await storeResult(parsed.data)) === "stored" && parsed.data.status === "SCORED") {
        await enqueueReportGeneration(assessment.id);
      }
    } else if (expired(assessment.queuedAt)) {
      if (await markFailed(assessment.id, "TIMEOUT")) counts.timedOut += 1;
    } else if (status?.status === "FAILED") {
      // The job ended without a result (an error inside the service).
      await markFailed(assessment.id, "INTERNAL_ERROR");
    } else if (status === null || status.status === "NOT_FOUND") {
      // The service lost the job (its Redis keeps no data across restarts): send it again.
      await markNotSubmitted(assessment.id);
    } else {
      await markPolled(assessment.id, status.status === "RUNNING");
    }
  }
  if (counts.submitted || counts.polled || counts.timedOut) log.info(counts, "assessment sweep");
  return counts;
}
