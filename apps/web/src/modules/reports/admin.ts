import { z } from "zod";
import { enqueueReportGeneration, enqueueReportSending } from "@/lib/report-jobs";
import type { RequestContext } from "@/lib/request-context";
import { type AdminActor, assertPermission } from "@/modules/identity";
import { approve, findReportForReview, findReports, revokeLinks, saveEdits } from "./repository";
import { allText, applyEdits, findBlockedPhrases } from "./rules";
import { type ReportContent, reportContentSchema, type ReportListQuery } from "./schemas";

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

export async function regenerateReport(actor: AdminActor, reportId: string): Promise<boolean> {
  assertPermission(actor, "reports.review");
  const report = await getReportForReview(actor, reportId);
  if (!report || !["DRAFT", "FAILED"].includes(report.status)) return false;
  await enqueueReportGeneration(report.assessmentId, { regenerate: true, actorId: actor.userId });
  return true;
}

/** Approves the report and queues the email. Also used to send again with a new link. */
export async function approveAndSendReport(actor: AdminActor, reportId: string, context: RequestContext): Promise<boolean> {
  assertPermission(actor, "reports.review");
  const approved = await approve(reportId, actor.userId, context);
  if (!approved) return false;
  await enqueueReportSending(approved.assessmentId);
  return true;
}

export async function revokeReportLinks(actor: AdminActor, reportId: string, context: RequestContext): Promise<number> {
  assertPermission(actor, "reports.review");
  return revokeLinks(reportId, actor.userId, context);
}
