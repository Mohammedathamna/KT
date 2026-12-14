import { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/lib/db";
import type { RequestContext } from "@/lib/request-context";
import { recordAudit } from "@/modules/audit";
import { linkExpiry, REPORTS_PAGE_SIZE, type ReportSource } from "./rules";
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

/** Marks generation as started (creating the report row on first use). */
export async function startGeneration(assessmentId: string, locale: "en" | "ar") {
  return getDb().$transaction(async (tx) => {
    const report = await tx.aIReport.upsert({
      where: { assessmentId },
      create: { assessmentId, locale, status: "GENERATING" },
      update: { status: "GENERATING", failureReason: null },
      select: { id: true, status: true },
    });
    await tx.assessment.updateMany({ where: { id: assessmentId, status: "SCORED" }, data: { status: "REPORTING" } });
    return report;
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

export async function saveDraft(reportId: string, generated: Generated) {
  await getDb().$transaction(async (tx) => {
    await tx.aIReport.update({
      where: { id: reportId },
      data: {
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
  });
}

export async function markFailed(reportId: string, reason: string, usage: Record<string, number>) {
  await getDb().$transaction(async (tx) => {
    await tx.aIReport.update({ where: { id: reportId }, data: { status: "FAILED", failureReason: reason.slice(0, 200), usage } });
    await recordAudit({ actorId: null, action: "report.failed", targetType: "Report", targetId: reportId, metadata: { reason: reason.slice(0, 200) } }, tx);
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

/** Approves a draft for sending. False when it is no longer a draft. */
export async function approve(reportId: string, actorId: string, context: RequestContext) {
  return getDb().$transaction(async (tx) => {
    const { count } = await tx.aIReport.updateMany({
      where: { id: reportId, status: { in: ["DRAFT", "SENT"] } },
      data: { status: "APPROVED", approvedById: actorId, approvedAt: new Date() },
    });
    if (count === 0) return null;
    await recordAudit({ actorId, action: "report.approved", targetType: "Report", targetId: reportId, context }, tx);
    return tx.aIReport.findUniqueOrThrow({ where: { id: reportId }, select: { assessmentId: true } });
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

/** Replaces any active link with a new one (only the hash is stored). */
export async function createShareLink(reportId: string, tokenHash: string, now: Date) {
  await getDb().$transaction([
    getDb().reportShareLink.updateMany({ where: { reportId, revokedAt: null }, data: { revokedAt: now } }),
    getDb().reportShareLink.create({ data: { reportId, tokenHash, expiresAt: linkExpiry(now) } }),
  ]);
}

/** After the email went out: SENT, the assessment COMPLETED, an activity on the lead. */
export async function markSent(reportId: string, assessmentId: string, leadId: string | null) {
  await getDb().$transaction(async (tx) => {
    await tx.aIReport.update({ where: { id: reportId }, data: { status: "SENT", sentAt: new Date() } });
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
 * report is not sent. Counts the view.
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
  if (!link || link.revokedAt || link.expiresAt <= now || link.report.status !== "SENT") return null;
  await getDb().reportShareLink.update({ where: { id: link.id }, data: { viewCount: { increment: 1 }, lastViewedAt: now } });
  return { ...link.report, expiresAt: link.expiresAt };
}
