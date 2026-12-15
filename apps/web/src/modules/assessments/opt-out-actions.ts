"use server";

import { revalidatePath } from "next/cache";
import { logger } from "@/lib/logger";
import { currentRequestContext, ForbiddenError, requireAdminAction } from "@/modules/identity";
import { addScanOptOut, removeScanOptOut } from "./opt-outs";
import type { UrlProblem } from "./rules";

/** Server actions for the host opt-out list (SECURITY.md section 4): thin wrappers around opt-outs.ts. */

const log = logger.child({ component: "scan-opt-out" });

export type OptOutFormState =
  | { status: "idle" | "removed" | "notFound" | "forbidden" | "error" }
  | { status: "added" | "exists"; host: string }
  | { status: "invalid"; field: "host" | "note"; problem: UrlProblem | "required" | "tooLong"; values: { host: string; note: string } };

async function writer() {
  try {
    return await requireAdminAction("assessments.write");
  } catch {
    return null;
  }
}

function text(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value.slice(0, 2000) : "";
}

export async function addOptOutAction(_previous: OptOutFormState, formData: FormData): Promise<OptOutFormState> {
  const actor = await writer();
  if (!actor) return { status: "forbidden" };
  const values = { host: text(formData, "host"), note: text(formData, "note") };
  try {
    const result = await addScanOptOut(actor, values, await currentRequestContext());
    if (result.status === "invalid") return { ...result, values };
    revalidatePath("/admin/assessments/opt-outs");
    return result;
  } catch (error) {
    if (error instanceof ForbiddenError) return { status: "forbidden" };
    log.error({ err: error }, "adding a host to the opt-out list failed");
    return { status: "error" };
  }
}

export async function removeOptOutAction(_previous: OptOutFormState, formData: FormData): Promise<OptOutFormState> {
  const actor = await writer();
  if (!actor) return { status: "forbidden" };
  try {
    const removed = await removeScanOptOut(actor, formData.get("id"), await currentRequestContext());
    if (removed) revalidatePath("/admin/assessments/opt-outs");
    return { status: removed ? "removed" : "notFound" };
  } catch (error) {
    if (error instanceof ForbiddenError) return { status: "forbidden" };
    log.error({ err: error }, "removing a host from the opt-out list failed");
    return { status: "error" };
  }
}
