import { z } from "zod";
import type { RequestContext } from "@/lib/request-context";
import { type AdminActor, assertPermission } from "@/modules/identity";
import { approve, findReportForReview, findReports, requestRewrite, restartWork, revokeLinks, saveEdits } from "./repository";
import { allText, applyEdits, findBlockedPhrases } from "./rules";
import { type ReportContent, reportContentSchema, type ReportListQuery } from "./schemas";
import { queueWork } from "./service";

/** Team actions on reports (decision 0013, item 5). Every function checks the permission first. */

export async function listReports(actor: AdminActor, query: ReportListQuery) {
  assertPermission(actor, "reports.read");
  return findReports(query);
}

export async function getReportForReview(actor: AdminActor, reportId: string) {
  assertPermission(actor, "reports.read");
  if (!z.uuid().safeParse(reportId).success) return null;
  const report = await findReportForReview(reportId);
  if (!report) return null;
  const content = reportContentSchema.safeParse(report.content);
  return { ...report, content: content.success ? content.data : null };
}

export type ReviewResult = { status: "saved" } | { status: "blocked"; count: number } | { status: "invalid" } | { status: "not-draft" };

/** Saves the team's edits after the same checks as a generated report. */
export async function editReport(actor: AdminActor, reportId: string, values: Record<string, unknown>, context: RequestContext): Promise<ReviewResult> {
  assertPermission(actor, "reports.review");
  const report = await getReportForReview(actor, reportId);
  if (!report?.content || report.status !== "DRAFT") return { status: "not-draft" };
  const edited: ReportContent = applyEdits(report.content, values);
  const parsed = reportContentSchema.safeParse(edited);
  if (!parsed.success || !edited.executiveSummary) return { status: "invalid" };
  if (allText(edited).split("\n").some((text) => text.length > 5000) || edited.executiveSummary.length > 2000) return { status: "invalid" };
  const blocked = findBlockedPhrases(allText(edited));
  if (blocked.length > 0) return { status: "blocked", count: blocked.length };
  return (await saveEdits(reportId, parsed.data, actor.userId, context)) ? { status: "saved" } : { status: "not-draft" };
}

/** "delayed": saved, but the queue is unavailable; the report sweep queues it when it is back. */
export type WorkRequest = "queued" | "delayed" | "refused";

const queueNow = async (reportId: string): Promise<WorkRequest> => ((await queueWork(reportId)) ? "queued" : "delayed");

/** A second click on a request that is still open: nothing new is started. */
function repeated(report: { workRequestedAt: Date | null; workQueuedAt: Date | null }): WorkRequest {
  if (!report.workRequestedAt) return "refused";
  return report.workQueuedAt ? "queued" : "delayed";
}

export async function regenerateReport(actor: AdminActor, reportId: string): Promise<WorkRequest> {
  assertPermission(actor, "reports.review");
  if (!z.uuid().safeParse(reportId).success) return "refused";
  if (await requestRewrite(reportId, actor.userId, new Date())) return queueNow(reportId);
  const report = await getReportForReview(actor, reportId);
  return report?.status === "GENERATING" ? repeated(report) : "refused";
}

/**
 * Approves and asks for sending in one database step, then queues it. `shownSentAt` is the last
 * sending the page showed ("" for a draft), so a click from an old page never sends twice.
 */
export async function approveAndSendReport(actor: AdminActor, reportId: string, shownSentAt: string, context: RequestContext): Promise<WorkRequest> {
  assertPermission(actor, "reports.review");
  const shown = z.union([z.literal(""), z.iso.datetime()]).safeParse(shownSentAt);
  if (!shown.success) return "refused";
  const report = await getReportForReview(actor, reportId);
  if (!report?.content) return "refused";
  if (await approve(reportId, shown.data ? new Date(shown.data) : null, actor.userId, context)) return queueNow(reportId);
  const current = await getReportForReview(actor, reportId);
  return current?.status === "APPROVED" ? repeated(current) : "refused";
}

/** Starts work again that was given up or never reached the queue. */
export async function retryReport(actor: AdminActor, reportId: string, context: RequestContext): Promise<WorkRequest> {
  assertPermission(actor, "reports.review");
  if (!z.uuid().safeParse(reportId).success) return "refused";
  return (await restartWork(reportId, actor.userId, new Date(), context)) ? queueNow(reportId) : "refused";
}

export async function revokeReportLinks(actor: AdminActor, reportId: string, context: RequestContext): Promise<number> {
  assertPermission(actor, "reports.review");
  if (!z.uuid().safeParse(reportId).success) return 0;
  return revokeLinks(reportId, actor.userId, context);
}
