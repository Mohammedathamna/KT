import type { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/lib/db";
import type { RequestContext } from "@/lib/request-context";
import { recordAudit } from "@/modules/audit";
import { ASSESSMENTS_PAGE_SIZE } from "./rules";
import type { AssessmentFormInput, AssessmentListQuery, AssessmentResult, ReportRequestInput } from "./schemas";

/**
 * Database access for the assessments module (docs/DATABASE.md 4.3). A change and its
 * activity and audit entries are written in one transaction. Public reads go through the
 * hash of the visitor's access token and never return lead or contact details.
 */

const reusableSelect = {
  id: true,
  overallScore: true,
  isPartial: true,
  scoringVersion: true,
  engineVersion: true,
  finalUrl: true,
  measuredAt: true,
  limitations: true,
  signals: true,
  hostingCountry: true,
  categories: { select: { category: true, score: true, weight: true, status: true } },
  findings: { select: { category: true, code: true, severity: true, title: true, description: true, evidence: true, source: true } },
} satisfies Prisma.AssessmentSelect;

export type ReusableAssessment = Prisma.AssessmentGetPayload<{ select: typeof reusableSelect }>;

/** The newest public result for the same address measured since `since` (24-hour reuse). */
export function findReusableAssessment(normalizedUrl: string, since: Date) {
  return getDb().assessment.findFirst({
    where: {
      use: "PUBLIC",
      reusedFromId: null,
      status: { in: ["SCORED", "REPORTING", "COMPLETED"] },
      // A partial result (for example PageSpeed unavailable that day) is not reused: a new run may measure everything.
      isPartial: false,
      measuredAt: { gte: since },
      website: { normalizedUrl },
    },
    orderBy: { measuredAt: "desc" },
    select: reusableSelect,
  });
}

interface NewAssessment {
  input: AssessmentFormInput;
  normalizedUrl: string;
  host: string;
  accessTokenHash: string;
  reuse: ReusableAssessment | null;
  expiresAt: Date;
}

/**
 * Creates the website and the assessment from the public form. They have no owner until the
 * visitor asks for the report (decision 0017), so the audit entry carries no IP address.
 */
export async function createPublicAssessment({ input, normalizedUrl, host, accessTokenHash, reuse, expiresAt }: NewAssessment) {
  return getDb().$transaction(async (tx) => {
    const website = await tx.website.create({
      data: { inputUrl: input.url, normalizedUrl, host },
      select: { id: true },
    });
    const assessment = await tx.assessment.create({
      data: {
        websiteId: website.id,
        locale: input.reportLocale,
        businessType: input.businessType,
        country: input.country,
        accessTokenHash,
        expiresAt,
        ...(reuse ? reusedFields(reuse) : {}),
      },
      select: { id: true, status: true },
    });
    await recordAudit(
      {
        actorId: null,
        action: "assessment.requested",
        targetType: "Assessment",
        targetId: assessment.id,
        metadata: { host, ...(reuse ? { reusedFromId: reuse.id } : {}) },
      },
      tx,
    );
    return assessment;
  });
}

/** Where a scan can be claimed: a stored result that nobody asked the report of, not yet expired. */
const claimable = (accessTokenHash: string, now: Date) =>
  ({ accessTokenHash, status: "SCORED", leadId: null, organizationId: null, expiresAt: { gt: now } }) satisfies Prisma.AssessmentWhereInput;

/**
 * The visitor asks for the report: creates the lead and its contact and gives it the scan.
 * Null when there is nothing to claim (unknown, unfinished, expired or already claimed). The
 * scan is claimed first, so of two requests at the same moment only one creates a lead.
 */
export async function claimAssessment(accessTokenHash: string, input: ReportRequestInput, now: Date, context: RequestContext) {
  return getDb().$transaction(async (tx) => {
    const [locked] = await tx.$queryRaw<{ id: string }[]>`SELECT "id"::text FROM "Assessment" WHERE "accessTokenHash" = ${accessTokenHash} FOR UPDATE`;
    if (!locked) return null;
    const assessment = await tx.assessment.findFirst({
      where: claimable(accessTokenHash, now),
      select: { id: true, websiteId: true, businessType: true, country: true },
    });
    if (!assessment) return null;

    const lead = await tx.lead.create({
      data: {
        source: "ASSESSMENT_FORM",
        status: "ASSESSMENT_COMPLETED",
        businessType: assessment.businessType ?? "OTHER",
        country: assessment.country,
        locale: input.locale,
        objective: input.objective ?? null,
        consentAt: now,
        contacts: { create: { name: input.name, email: input.email, isPrimary: true } },
        activities: { create: { type: "SYSTEM", body: "", metadata: { event: "created", source: "ASSESSMENT_FORM" } } },
      },
      select: { id: true, source: true, businessType: true, locale: true },
    });
    await tx.assessment.update({ where: { id: assessment.id }, data: { leadId: lead.id, expiresAt: null } });
    await tx.website.update({ where: { id: assessment.websiteId }, data: { leadId: lead.id } });
    await recordAudit(
      { actorId: null, action: "lead.created", targetType: "Lead", targetId: lead.id, metadata: { source: "ASSESSMENT_FORM" }, context },
      tx,
    );
    await recordAudit(
      { actorId: null, action: "assessment.report_requested", targetType: "Assessment", targetId: assessment.id, metadata: { leadId: lead.id }, context },
      tx,
    );
    return { lead, assessmentId: assessment.id };
  });
}

/**
 * Deletes scans whose visitor never asked for the report, with their scores and findings
 * (cascade from the website). Returns how many were deleted.
 */
export async function deleteExpiredUnclaimed(now: Date, take = 100): Promise<number> {
  return getDb().$transaction(async (tx) => {
    const expired = await tx.assessment.findMany({
      where: { expiresAt: { lte: now }, leadId: null, organizationId: null },
      orderBy: { expiresAt: "asc" },
      take,
      select: { websiteId: true },
    });
    if (expired.length === 0) return 0;
    const { count } = await tx.website.deleteMany({
      where: { id: { in: expired.map((item) => item.websiteId) }, leadId: null, organizationId: null },
    });
    await recordAudit({ actorId: null, action: "assessment.unclaimed_deleted", targetType: "Assessment", targetId: null, metadata: { count } }, tx);
    return count;
  });
}

/** A copy of a recent result: each visitor (later each lead) keeps its own rows (data isolation). */
function reusedFields(reuse: ReusableAssessment) {
  return {
    status: "SCORED" as const,
    reusedFromId: reuse.id,
    overallScore: reuse.overallScore,
    isPartial: reuse.isPartial,
    scoringVersion: reuse.scoringVersion,
    engineVersion: reuse.engineVersion,
    finalUrl: reuse.finalUrl,
    measuredAt: reuse.measuredAt,
    limitations: reuse.limitations as Prisma.InputJsonValue,
    signals: reuse.signals as Prisma.InputJsonValue,
    hostingCountry: reuse.hostingCountry,
    submittedAt: new Date(),
    categories: { create: reuse.categories },
    findings: {
      create: reuse.findings.map((finding) => ({
        ...finding,
        title: finding.title as Prisma.InputJsonValue,
        description: finding.description as Prisma.InputJsonValue,
        evidence: finding.evidence as Prisma.InputJsonValue,
      })),
    },
  };
}

export async function markSubmitted(assessmentId: string) {
  await getDb().assessment.updateMany({ where: { id: assessmentId, submittedAt: null }, data: { submittedAt: new Date() } });
}

/** The visitor's status page. No lead, contact, signal or finding fields (findings stay in the admin until reports, M5). */
export async function findPublicAssessment(accessTokenHash: string, now: Date) {
  const found = await getDb().assessment.findFirst({
    where: { accessTokenHash, OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] },
    select: {
      leadId: true,
      organizationId: true,
      id: true,
      status: true,
      locale: true,
      overallScore: true,
      isPartial: true,
      failureCode: true,
      limitations: true,
      measuredAt: true,
      finalUrl: true,
      website: { select: { inputUrl: true, host: true } },
      categories: { select: { category: true, score: true, status: true, weight: true } },
    },
  });
  if (!found) return null;
  const { leadId, organizationId, ...assessment } = found;
  return { ...assessment, reportRequested: leadId !== null || organizationId !== null };
}

export type StoreOutcome = "stored" | "duplicate" | "not-found";
export interface StoredResult {
  outcome: StoreOutcome;
  /** Somebody already asked for the report: it can be written as soon as the result is stored. */
  reportRequested: boolean;
}

/**
 * Stores a result from the assessment service. Idempotent: once a result is stored, later
 * deliveries (retries of the same callback, or the polling fallback) change nothing.
 */
export async function storeResult(result: AssessmentResult): Promise<StoredResult> {
  return getDb().$transaction(async (tx) => {
    const current = await tx.assessment.findUnique({
      where: { id: result.assessment_id },
      select: { id: true, status: true, resultAttempt: true, leadId: true, organizationId: true },
    });
    if (!current) return { outcome: "not-found", reportRequested: false };
    const reportRequested = current.leadId !== null || current.organizationId !== null;
    if (current.resultAttempt !== null || ["FAILED", "CANCELLED", "SCORED", "REPORTING", "COMPLETED"].includes(current.status)) {
      return { outcome: "duplicate", reportRequested };
    }

    const scored = result.status === "SCORED";
    await tx.assessment.update({
      where: { id: current.id },
      data: {
        status: result.status,
        failureCode: scored ? null : (result.failure_code ?? "INTERNAL_ERROR"),
        overallScore: result.overall_score ?? null,
        isPartial: result.is_partial,
        scoringVersion: result.scoring_version,
        engineVersion: result.engine_version,
        finalUrl: result.final_url ?? null,
        measuredAt: new Date(result.measured_at),
        limitations: result.limitations as Prisma.InputJsonValue,
        signals: result.signals as Prisma.InputJsonValue,
        hostingCountry: result.signals.hosting_country ?? null,
        resultAttempt: result.attempt,
        categories: { create: result.categories },
        findings: {
          create: result.findings.map((finding) => ({
            category: finding.category,
            code: finding.code,
            severity: finding.severity,
            title: finding.title,
            description: finding.description,
            evidence: finding.evidence as Prisma.InputJsonValue,
            source: finding.source,
          })),
        },
        artifacts: {
          create: result.artifacts.map((artifact) => ({
            kind: artifact.kind,
            storageKey: artifact.storage_key,
            sha256: artifact.sha256,
            sizeBytes: artifact.size_bytes,
            expiresAt: new Date(artifact.expires_at),
          })),
        },
      },
    });

    if (current.leadId) await recordLeadOutcome(tx, current.leadId, current.id, scored);
    await recordAudit(
      {
        actorId: null,
        action: scored ? "assessment.result_stored" : "assessment.failed",
        targetType: "Assessment",
        targetId: current.id,
        metadata: { attempt: result.attempt, ...(scored ? { overallScore: result.overall_score ?? null } : { failureCode: result.failure_code ?? null }) },
      },
      tx,
    );
    return { outcome: "stored", reportRequested };
  });
}

/** Moves the lead from Assessment Pending to Assessment Completed, or notes the failure. */
async function recordLeadOutcome(tx: Prisma.TransactionClient, leadId: string, assessmentId: string, scored: boolean) {
  const lead = await tx.lead.findUnique({ where: { id: leadId }, select: { status: true } });
  if (!lead) return;
  if (scored && lead.status === "ASSESSMENT_PENDING") {
    await tx.lead.update({ where: { id: leadId }, data: { status: "ASSESSMENT_COMPLETED" } });
    await tx.activity.create({
      data: { leadId, type: "STATUS_CHANGE", body: "", metadata: { from: "ASSESSMENT_PENDING", to: "ASSESSMENT_COMPLETED", assessmentId } },
    });
  } else if (!scored) {
    await tx.activity.create({ data: { leadId, type: "SYSTEM", body: "", metadata: { event: "assessment_failed", assessmentId } } });
  }
}

/**
 * Marks an assessment that never produced a result: TIMEOUT after the 30-minute limit, or
 * INTERNAL_ERROR when the service reports the job failed without a result.
 */
export async function markFailed(assessmentId: string, failureCode: "TIMEOUT" | "INTERNAL_ERROR" | "OPTED_OUT") {
  return getDb().$transaction(async (tx) => {
    const { count } = await tx.assessment.updateMany({
      where: { id: assessmentId, status: { in: ["QUEUED", "RUNNING"] }, resultAttempt: null },
      data: { status: "FAILED", failureCode },
    });
    if (count === 0) return false;
    const assessment = await tx.assessment.findUniqueOrThrow({ where: { id: assessmentId }, select: { leadId: true } });
    if (assessment.leadId) await recordLeadOutcome(tx, assessment.leadId, assessmentId, false);
    await recordAudit(
      { actorId: null, action: "assessment.failed", targetType: "Assessment", targetId: assessmentId, metadata: { failureCode } },
      tx,
    );
    return true;
  });
}

const engineRequestSelect = {
  id: true,
  queuedAt: true,
  locale: true,
  use: true,
  website: { select: { normalizedUrl: true } },
} satisfies Prisma.AssessmentSelect;

/** Assessments the service has not accepted yet (it was unreachable when the form was sent). */
export function findUnsubmitted(createdBefore: Date, take = 20) {
  return getDb().assessment.findMany({
    where: { status: "QUEUED", submittedAt: null, createdAt: { lt: createdBefore } },
    orderBy: { createdAt: "asc" },
    take,
    select: engineRequestSelect,
  });
}

/** Submitted assessments without a result: ask the service (fallback polling). */
export function findAwaitingResult(queuedBefore: Date, polledBefore: Date, take = 20) {
  return getDb().assessment.findMany({
    where: {
      status: { in: ["QUEUED", "RUNNING"] },
      submittedAt: { not: null },
      queuedAt: { lt: queuedBefore },
      OR: [{ lastPolledAt: null }, { lastPolledAt: { lt: polledBefore } }],
    },
    orderBy: { queuedAt: "asc" },
    take,
    select: { id: true, queuedAt: true },
  });
}

/** The service no longer knows the job (its Redis was restarted): send it again. */
export async function markNotSubmitted(assessmentId: string) {
  await getDb().assessment.updateMany({
    where: { id: assessmentId, status: { in: ["QUEUED", "RUNNING"] }, resultAttempt: null },
    data: { submittedAt: null, status: "QUEUED" },
  });
}

export async function markPolled(assessmentId: string, running: boolean) {
  await getDb().assessment.updateMany({
    where: { id: assessmentId, status: { in: ["QUEUED", "RUNNING"] } },
    data: { lastPolledAt: new Date(), ...(running ? { status: "RUNNING" } : {}) },
  });
}

// Admin -----------------------------------------------------------------------

export async function findAssessments(query: AssessmentListQuery) {
  const where: Prisma.AssessmentWhereInput = query.status ? { status: query.status } : {};
  const [items, total] = await getDb().$transaction([
    getDb().assessment.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (query.page - 1) * ASSESSMENTS_PAGE_SIZE,
      take: ASSESSMENTS_PAGE_SIZE,
      select: {
        id: true,
        status: true,
        overallScore: true,
        isPartial: true,
        failureCode: true,
        createdAt: true,
        reusedFromId: true,
        expiresAt: true,
        website: { select: { host: true } },
        lead: { select: { id: true, businessName: true, contacts: { where: { isPrimary: true }, select: { name: true }, take: 1 } } },
      },
    }),
    getDb().assessment.count({ where }),
  ]);
  return { items, total };
}

export function findAssessmentDetail(assessmentId: string) {
  return getDb().assessment.findUnique({
    where: { id: assessmentId },
    select: {
      id: true,
      status: true,
      use: true,
      tier: true,
      locale: true,
      overallScore: true,
      isPartial: true,
      scoringVersion: true,
      engineVersion: true,
      failureCode: true,
      finalUrl: true,
      measuredAt: true,
      queuedAt: true,
      createdAt: true,
      limitations: true,
      signals: true,
      hostingCountry: true,
      reusedFromId: true,
      expiresAt: true,
      website: { select: { inputUrl: true, normalizedUrl: true, host: true } },
      lead: { select: { id: true, businessName: true, status: true } },
      categories: { select: { category: true, score: true, weight: true, status: true } },
      findings: {
        select: { id: true, category: true, code: true, severity: true, title: true, description: true, evidence: true, source: true },
        orderBy: [{ category: "asc" }, { severity: "asc" }, { code: "asc" }],
      },
      // The assessment service deletes the files after this date.
      artifacts: { where: { expiresAt: { gt: new Date() } }, select: { kind: true, sizeBytes: true, expiresAt: true } },
      report: { select: { id: true, status: true } },
    },
  });
}

/** The assessments of one lead, newest first (lead page in the admin). */
export function findLeadAssessments(leadId: string) {
  return getDb().assessment.findMany({
    where: { leadId },
    orderBy: { createdAt: "desc" },
    take: 20,
    select: { id: true, status: true, overallScore: true, createdAt: true, website: { select: { host: true } } },
  });
}

/** Assessments requested since a moment, counted by status (admin overview). */
export async function countAssessmentsSince(since: Date) {
  const rows = await getDb().assessment.groupBy({ by: ["status"], where: { createdAt: { gte: since } }, _count: { _all: true } });
  return rows.map((row) => ({ status: row.status, count: row._count._all }));
}
