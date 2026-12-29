"use server";

import { revalidatePath } from "next/cache";
import { logger } from "@/lib/logger";
import { currentRequestContext, ForbiddenError, requireAdminAction } from "@/modules/identity";
import { approveAndSendReport, editReport, regenerateReport, retryReport, revokeReportLinks } from "./admin";

/** Server actions of the reports module (team review, decision 0013): thin wrappers around admin.ts. */

const log = logger.child({ component: "reports" });

export type ReportActionState =
  | { status: "idle" }
  | { status: "saved" | "queued" | "sending" | "delayed" | "revoked" | "forbidden" | "invalid" | "not-draft" | "error" }
  | { status: "blocked"; count: number };

async function run(formData: FormData, action: (reportId: string, values: Record<string, FormDataEntryValue>) => Promise<ReportActionState>): Promise<ReportActionState> {
  const reportId = formData.get("reportId");
  if (typeof reportId !== "string") return { status: "invalid" };
  let result: ReportActionState;
  try {
    result = await action(reportId, Object.fromEntries(formData.entries()));
  } catch (error) {
    if (error instanceof ForbiddenError || (error instanceof Error && error.message === "Not signed in to the admin")) return { status: "forbidden" };
    log.error({ err: error, reportId }, "report action failed");
    return { status: "error" };
  }
  revalidatePath(`/admin/reports/${reportId}`);
  revalidatePath("/admin/reports");
  return result;
}

export async function editReportAction(_previous: ReportActionState, formData: FormData): Promise<ReportActionState> {
  return run(formData, async (reportId, values) => {
    const actor = await requireAdminAction("reports.review");
    return editReport(actor, reportId, values, await currentRequestContext());
  });
}

export async function regenerateReportAction(_previous: ReportActionState, formData: FormData): Promise<ReportActionState> {
  return run(formData, async (reportId) => {
    const actor = await requireAdminAction("reports.review");
    const outcome = await regenerateReport(actor, reportId);
    return { status: outcome === "refused" ? "not-draft" : outcome };
  });
}

export async function approveAndSendReportAction(_previous: ReportActionState, formData: FormData): Promise<ReportActionState> {
  return run(formData, async (reportId, values) => {
    const actor = await requireAdminAction("reports.review");
    const outcome = await approveAndSendReport(actor, reportId, String(values.shownSentAt ?? ""), await currentRequestContext());
    return { status: outcome === "refused" ? "not-draft" : outcome === "queued" ? "sending" : outcome };
  });
}

export async function retryReportAction(_previous: ReportActionState, formData: FormData): Promise<ReportActionState> {
  return run(formData, async (reportId) => {
    const actor = await requireAdminAction("reports.review");
    const outcome = await retryReport(actor, reportId, await currentRequestContext());
    return { status: outcome === "refused" ? "not-draft" : outcome };
  });
}

export async function revokeReportLinksAction(_previous: ReportActionState, formData: FormData): Promise<ReportActionState> {
  return run(formData, async (reportId) => {
    const actor = await requireAdminAction("reports.review");
    await revokeReportLinks(actor, reportId, await currentRequestContext());
    return { status: "revoked" };
  });
}
