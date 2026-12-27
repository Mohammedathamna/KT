import { randomUUID } from "node:crypto";
import { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/lib/db";
import type { RequestContext } from "@/lib/request-context";
import { recordAudit } from "@/modules/audit";
import { linkExpiry, REPORTS_PAGE_SIZE, type ReportSource, type SendProblem } from "./rules";
import type { ReportContent, ReportListQuery } from "./schemas";

/**
 * Database access for the reports module (DATABASE.md 4.4). Report changes and their audit
 * entries are written in one transaction. Public reads go through the hash of the link token.
 */

/** What a report is written from, or null when the assessment has no scored result. */
export async function loadReportSource(assessmentId: string): Promise<ReportSource | null> {
  const assessment = await getDb().assessment.findUnique({
    where: { id: assessmentId },
    select: {
      status: true,
      locale: true,
      overallScore: true,
      isPartial: true,
      measuredAt: true,
      limitations: true,
      website: { select: { host: true } },
      lead: { select: { businessType: true } },
      categories: { select: { category: true, score: true, status: true, weight: true } },
      findings: { select: { id: true, code: true, category: true, severity: true, title: true, description: true, evidence: true } },
    },
  });
  if (!assessment || !["SCORED", "REPORTING", "COMPLETED"].includes(assessment.status)) return null;
  const order = ["PERFORMANCE", "SEO", "ACCESSIBILITY", "MOBILE", "TECHNICAL_QUALITY"];
  return {
    locale: assessment.locale,
    host: assessment.website.host,
    businessType: assessment.lead?.businessType ?? "OTHER",
    overallScore: assessment.overallScore,
    isPartial: assessment.isPartial,
    measuredAt: assessment.measuredAt,
    categories: [...assessment.categories].sort((a, b) => order.indexOf(a.category) - order.indexOf(b.category)),
    limitations: assessment.limitations as ReportSource["limitations"],
    findings: assessment.findings,
  };
}

// Durable work (decision 0018) --------------------------------------------------
// The report row says what is to be done; a queue job only wakes a worker. A worker takes a
// short lease, and every result is stored only by the holder of that lease.

/** Fields of a fresh request for work. */
const newWork = (now: Date, requestedById: string | null) => ({
  workRequestedAt: now,
  workRequestedById: requestedById,
  workQueuedAt: null,
  workAttempts: 0,
  leaseToken: null,
  leaseUntil: null,
  deliveryStartedAt: null,
  failureReason: null,
});
const noWork = { workRequestedAt: null, workRequestedById: null, workQueuedAt: null, leaseToken: null, leaseUntil: null, deliveryStartedAt: null };
const leaseFree = (now: Date) => ({ OR: [{ leaseUntil: null }, { leaseUntil: { lt: now } }] }) satisfies Prisma.AIReportWhereInput;

/** Creates the report row of a scored assessment on first use. An existing report is not touched. */
export async function ensureReport(assessmentId: string, locale: "en" | "ar", now: Date) {
  await getDb().$transaction(async (tx) => {
    const { count } = await tx.aIReport.createMany({ data: [{ assessmentId, locale, status: "GENERATING", workRequestedAt: now }], skipDuplicates: true });
    if (count > 0) await tx.assessment.updateMany({ where: { id: assessmentId, status: "SCORED" }, data: { status: "REPORTING" } });
  });
}

export interface Lease {
  reportId: string;
  token: string;
  attempts: number;
  requestedById: string | null;
}

/** Takes the waiting work of a report. Null when there is none, or another worker has it. */
export async function takeLease(assessmentId: string, status: "GENERATING" | "APPROVED", now: Date, leaseMs: number): Promise<Lease | null> {
  const token = randomUUID();
  const { count } = await getDb().aIReport.updateMany({
    where: { assessmentId, status, workRequestedAt: { not: null }, deliveryStartedAt: null, ...leaseFree(now) },
    // workQueuedAt: a job exists, so the sweep leaves its retries alone for a while.
    data: { leaseToken: token, leaseUntil: new Date(now.getTime() + leaseMs), workQueuedAt: now, workAttempts: { increment: 1 } },
  });
  if (count === 0) return null;
  const report = await getDb().aIReport.findUnique({
    where: { assessmentId, leaseToken: token },
    select: { id: true, workAttempts: true, workRequestedById: true },
  });
  return report && { reportId: report.id, token, attempts: report.workAttempts, requestedById: report.workRequestedById };
}

/** Keeps the lease while a long AI call runs. False when it was lost. */
export async function renewLease(lease: Lease, until: Date): Promise<boolean> {
  const { count } = await getDb().aIReport.updateMany({ where: { id: lease.reportId, leaseToken: lease.token }, data: { leaseUntil: until } });
  return count > 0;
}

/** Gives the work back for a later try (the email was certainly not sent). */
export async function releaseLease(lease: Lease) {
  await getDb().aIReport.updateMany({
    where: { id: lease.reportId, leaseToken: lease.token },
    data: { leaseToken: null, leaseUntil: null, deliveryStartedAt: null },
  });
}

export async function markQueued(reportId: string, requestedAt: Date, now: Date) {
  await getDb().aIReport.updateMany({ where: { id: reportId, workRequestedAt: requestedAt }, data: { workQueuedAt: now } });
}

/** Asks for a rewrite. Null when the report is not a draft or a failed one. */
export async function requestRewrite(reportId: string, actorId: string, now: Date) {
  const { count } = await getDb().aIReport.updateMany({
    where: { id: reportId, status: { in: ["DRAFT", "FAILED"] } },
    data: { status: "GENERATING", ...newWork(now, actorId) },
  });
  return count > 0;
}

/** Starts stopped or waiting work again, on the team's request. False while a worker has it. */
export async function restartWork(reportId: string, actorId: string, now: Date, context: RequestContext) {
  return getDb().$transaction(async (tx) => {
    const { count } = await tx.aIReport.updateMany({
      where: { id: reportId, status: { in: ["GENERATING", "APPROVED"] }, ...leaseFree(now) },
      data: newWork(now, actorId),
    });
    if (count > 0) await recordAudit({ actorId, action: "report.retried", targetType: "Report", targetId: reportId, context }, tx);
    return count > 0;
  });
}

/** Stops sending an approved report; the reason shows in the admin, where the team can retry. */
export async function stopSending(reportId: string, reason: SendProblem, leaseToken: string | null) {
  return getDb().$transaction(async (tx) => {
    const { count } = await tx.aIReport.updateMany({
      where: { id: reportId, status: "APPROVED", workRequestedAt: { not: null }, leaseToken },
      data: { ...noWork, failureReason: reason },
    });
    if (count > 0) await recordAudit({ actorId: null, action: "report.send_failed", targetType: "Report", targetId: reportId, metadata: { reason } }, tx);
    return count > 0;
  });
}

/** Work whose job may be lost: never queued, or queued long ago, and no worker has it. */
export function findStrandedWork(now: Date, queuedBefore: Date, take = 50) {
  return getDb().aIReport.findMany({
    where: {
      status: { in: ["GENERATING", "APPROVED"] },
      workRequestedAt: { not: null },
      AND: [leaseFree(now), { OR: [{ workQueuedAt: null }, { workQueuedAt: { lt: queuedBefore } }, { deliveryStartedAt: { not: null } }] }],
    },
    orderBy: { workRequestedAt: "asc" },
    take,
    select: workSelect,
  });
}

const workSelect = {
  id: true,
  assessmentId: true,
  status: true,
  workRequestedAt: true,
  workAttempts: true,
  leaseToken: true,
  deliveryStartedAt: true,
} satisfies Prisma.AIReportSelect;

export function findWork(reportId: string) {
  return getDb().aIReport.findUnique({ where: { id: reportId }, select: workSelect });
}

/** Scored assessments whose visitor asked for the report, but whose first job never ran. */
export function findUnwrittenReports(since: Date, take = 20) {
  return getDb().assessment.findMany({
    where: { status: "SCORED", report: null, updatedAt: { gte: since }, OR: [{ leadId: { not: null } }, { organizationId: { not: null } }] },
    orderBy: { updatedAt: "asc" },
    take,
    select: { id: true, locale: true },
  });
}

interface Generated {
  content: ReportContent;
  model: string;
  promptVersion: string;
  usage: { inputTokens: number; outputTokens: number; attempts: number };
  regenerated: boolean;
  actorId: string | null;
}

/** Stores the written report. False when the lease was lost: another worker has the work. */
export async function saveDraft(lease: Lease, generated: Generated): Promise<boolean> {
  const { reportId } = lease;
  return getDb().$transaction(async (tx) => {
    const { count } = await tx.aIReport.updateMany({
      where: { id: reportId, status: "GENERATING", leaseToken: lease.token },
      data: {
        ...noWork,
        status: "DRAFT",
        content: generated.content as Prisma.InputJsonValue,
        originalContent: Prisma.DbNull,
        model: generated.model,
        promptVersion: generated.promptVersion,
        usage: generated.usage,
        generatedAt: new Date(),
        failureReason: null,
        editedById: null,
        editedAt: null,
        approvedById: null,
        approvedAt: null,
      },
    });
    if (count === 0) return false;
    await recordAudit(
      {
        actorId: generated.actorId,
        action: generated.regenerated ? "report.regenerated" : "report.generated",
        targetType: "Report",
        targetId: reportId,
        metadata: { model: generated.model, promptVersion: generated.promptVersion, ...generated.usage },
      },
      tx,
    );
    return true;
  });
}

/** Ends writing as FAILED. `usage` is kept in the audit entry as well, because a rewrite replaces it. */
export async function markFailed(reportId: string, leaseToken: string | null, reason: string, usage?: Record<string, number>) {
  return getDb().$transaction(async (tx) => {
    const { count } = await tx.aIReport.updateMany({
      where: { id: reportId, status: "GENERATING", leaseToken },
      data: { ...noWork, status: "FAILED", failureReason: reason.slice(0, 200), ...(usage ? { usage } : {}) },
    });
    if (count === 0) return false;
    await recordAudit({ actorId: null, action: "report.failed", targetType: "Report", targetId: reportId, metadata: { reason: reason.slice(0, 200), ...usage } }, tx);
    return true;
  });
}

const reviewSelect = {
  id: true,
  assessmentId: true,
  locale: true,
  status: true,
  content: true,
  originalContent: true,
  model: true,
  promptVersion: true,
  usage: true,
  failureReason: true,
  generatedAt: true,
  editedAt: true,
  approvedAt: true,
  sentAt: true,
  workRequestedAt: true,
  workQueuedAt: true,
  leaseUntil: true,
  editedBy: { select: { name: true } },
  approvedBy: { select: { name: true } },
  shareLinks: { select: { id: true, expiresAt: true, revokedAt: true, viewCount: true, lastViewedAt: true, createdAt: true }, orderBy: { createdAt: "desc" } },
  assessment: {
    select: {
      id: true,
      overallScore: true,
      isPartial: true,
      measuredAt: true,
      limitations: true,
      website: { select: { host: true } },
      lead: { select: { id: true, businessName: true, contacts: { where: { isPrimary: true }, select: { name: true }, take: 1 } } },
      categories: { select: { category: true, score: true, status: true } },
      findings: { select: { id: true, code: true, category: true, severity: true, title: true } },
    },
  },
} satisfies Prisma.AIReportSelect;

export function findReportForReview(reportId: string) {
  return getDb().aIReport.findUnique({ where: { id: reportId }, select: reviewSelect });
}

export async function findReports(query: ReportListQuery) {
  const where: Prisma.AIReportWhereInput = query.status ? { status: query.status } : {};
  const [items, total] = await getDb().$transaction([
    getDb().aIReport.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (query.page - 1) * REPORTS_PAGE_SIZE,
      take: REPORTS_PAGE_SIZE,
      select: {
        id: true,
        status: true,
        locale: true,
        model: true,
        createdAt: true,
        sentAt: true,
        workRequestedAt: true,
        workQueuedAt: true,
        leaseUntil: true,
        assessment: { select: { overallScore: true, website: { select: { host: true } } } },
      },
    }),
    getDb().aIReport.count({ where }),
  ]);
  return { items, total };
}

/** Saves the team's edits. The first edit keeps the AI version in originalContent. */
export async function saveEdits(reportId: string, content: ReportContent, actorId: string, context: RequestContext) {
  return getDb().$transaction(async (tx) => {
    const current = await tx.aIReport.findUnique({ where: { id: reportId }, select: { status: true, content: true, originalContent: true } });
    if (!current || current.status !== "DRAFT") return false;
    await tx.aIReport.update({
      where: { id: reportId },
      data: {
        content: content as Prisma.InputJsonValue,
        ...(current.originalContent === null ? { originalContent: current.content as Prisma.InputJsonValue } : {}),
        editedById: actorId,
        editedAt: new Date(),
      },
    });
    await recordAudit({ actorId, action: "report.edited", targetType: "Report", targetId: reportId, context }, tx);
    return true;
  });
}

/**
 * Approves a report and asks for its sending in one step. `sentAt` is what the page showed:
 * null for a draft, or the last sending for "send again". A click from an old page therefore
 * changes nothing. False when the report has moved on.
 */
export async function approve(reportId: string, sentAt: Date | null, actorId: string, context: RequestContext) {
  return getDb().$transaction(async (tx) => {
    const now = new Date();
    const { count } = await tx.aIReport.updateMany({
      where: { id: reportId, ...(sentAt ? { status: "SENT", sentAt } : { status: "DRAFT" }) },
      data: { status: "APPROVED", approvedById: actorId, approvedAt: now, ...newWork(now, actorId) },
    });
    if (count === 0) return false;
    await recordAudit({ actorId, action: "report.approved", targetType: "Report", targetId: reportId, context }, tx);
    return true;
  });
}

/** Where the report email goes: the lead's primary contact, never sent to the model. */
export function findRecipient(assessmentId: string) {
  return getDb().aIReport.findUnique({
    where: { assessmentId },
    select: {
      id: true,
      status: true,
      locale: true,
      assessment: {
        select: {
          website: { select: { host: true } },
          lead: { select: { id: true, contacts: { where: { isPrimary: true }, select: { name: true, email: true }, take: 1 } } },
        },
      },
    },
  });
}

/**
 * Last step before the email: replaces any active link with a new one (only the hash is
 * stored) and notes that delivery starts. The update locks the report row, so there is never
 * more than one active link. False when the lease was lost.
 */
export async function startDelivery(lease: Lease, tokenHash: string, now: Date): Promise<boolean> {
  const { reportId } = lease;
  return getDb().$transaction(async (tx) => {
    const { count } = await tx.aIReport.updateMany({
      where: { id: reportId, status: "APPROVED", leaseToken: lease.token, deliveryStartedAt: null },
      data: { deliveryStartedAt: now },
    });
    if (count === 0) return false;
    await tx.reportShareLink.updateMany({ where: { reportId, revokedAt: null }, data: { revokedAt: now } });
    await tx.reportShareLink.create({ data: { reportId, tokenHash, expiresAt: linkExpiry(now) } });
    return true;
  });
}

/** After the email went out: SENT, the assessment COMPLETED, an activity on the lead. */
export async function markSent(lease: Lease, assessmentId: string, leadId: string | null) {
  const { reportId } = lease;
  await getDb().$transaction(async (tx) => {
    const { count } = await tx.aIReport.updateMany({
      where: { id: reportId, status: "APPROVED", leaseToken: lease.token },
      data: { ...noWork, status: "SENT", sentAt: new Date(), failureReason: null },
    });
    if (count === 0) return;
    await tx.assessment.update({ where: { id: assessmentId }, data: { status: "COMPLETED" } });
    if (leadId) await tx.activity.create({ data: { leadId, type: "SYSTEM", body: "", metadata: { event: "report_sent", reportId } } });
    await recordAudit({ actorId: null, action: "report.sent", targetType: "Report", targetId: reportId, metadata: { assessmentId } }, tx);
  });
}

export async function revokeLinks(reportId: string, actorId: string, context: RequestContext) {
  return getDb().$transaction(async (tx) => {
    const { count } = await tx.reportShareLink.updateMany({ where: { reportId, revokedAt: null }, data: { revokedAt: new Date() } });
    if (count > 0) await recordAudit({ actorId, action: "report.link_revoked", targetType: "Report", targetId: reportId, context }, tx);
    return count;
  });
}

/**
 * The visitor's report by link. Null when the link is unknown, revoked or expired, or the
 * report is not approved. APPROVED counts too: the email with the link can arrive just before
 * SENT is saved, and a link only ever exists for approved content. Counts the view.
 */
export async function findSharedReport(tokenHash: string, now: Date) {
  const link = await getDb().reportShareLink.findUnique({
    where: { tokenHash },
    select: {
      id: true,
      expiresAt: true,
      revokedAt: true,
      report: {
        select: {
          status: true,
          locale: true,
          content: true,
          assessment: {
            select: {
              overallScore: true,
              isPartial: true,
              measuredAt: true,
              limitations: true,
              website: { select: { host: true } },
              categories: { select: { category: true, score: true, status: true, weight: true } },
              findings: { select: { id: true, category: true, severity: true, title: true, evidence: true } },
            },
          },
        },
      },
    },
  });
  if (!link || link.revokedAt || link.expiresAt <= now || !["SENT", "APPROVED"].includes(link.report.status)) return null;
  await getDb().reportShareLink.update({ where: { id: link.id }, data: { viewCount: { increment: 1 }, lastViewedAt: now } });
  return { ...link.report, expiresAt: link.expiresAt };
}
