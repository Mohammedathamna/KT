"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { logger } from "@/lib/logger";
import { currentRequestContext, ForbiddenError, requireAdminAction } from "@/modules/identity";
import type { FieldErrors } from "./rules";
import { changeProject, type ProjectChange, startProject } from "./service";

/** Server actions for projects (decision 0015): thin wrappers around service.ts. */

const log = logger.child({ component: "projects" });

export type ProjectFormState =
  | { status: "idle" | "saved" | "notFound" | "forbidden" | "error" }
  | { status: "invalid"; errors: FieldErrors; values: Record<string, string> };

function textValues(formData: FormData): Record<string, string> {
  return Object.fromEntries([...formData.entries()].flatMap(([key, value]) => (typeof value === "string" ? [[key, value.slice(0, 10000)]] : [])));
}

async function projectWriter() {
  try {
    return await requireAdminAction("projects.write");
  } catch {
    return null;
  }
}

export async function startProjectAction(_previous: ProjectFormState, formData: FormData): Promise<ProjectFormState> {
  const actor = await projectWriter();
  if (!actor) return { status: "forbidden" };
  const values = textValues(formData);
  let result;
  try {
    result = await startProject(actor, values, await currentRequestContext());
  } catch (error) {
    if (error instanceof ForbiddenError) return { status: "forbidden" };
    log.error({ err: error }, "project creation failed");
    return { status: "error" };
  }
  if (result.status === "invalid") return { status: "invalid", errors: result.errors, values };
  if (result.status === "notFound") return { status: "notFound" };
  revalidatePath("/admin/projects");
  if (values.leadId) revalidatePath(`/admin/leads/${values.leadId}`);
  redirect(`/admin/projects/${result.id}`);
}

async function runChange(change: ProjectChange, formData: FormData): Promise<ProjectFormState> {
  const actor = await projectWriter();
  if (!actor) return { status: "forbidden" };
  const values = textValues(formData);
  try {
    const result = await changeProject(actor, change, values, await currentRequestContext());
    if (result.status === "invalid") return { status: "invalid", errors: result.errors, values };
    if (result.status === "saved") {
      revalidatePath(`/admin/projects/${values.projectId}`);
      revalidatePath("/admin/projects");
    }
    return { status: result.status };
  } catch (error) {
    if (error instanceof ForbiddenError) return { status: "forbidden" };
    log.error({ err: error, change }, "project change failed");
    return { status: "error" };
  }
}

export async function updateProjectAction(_previous: ProjectFormState, formData: FormData) {
  return runChange("details", formData);
}
export async function addMilestoneAction(_previous: ProjectFormState, formData: FormData) {
  return runChange("milestone", formData);
}
export async function updateMilestoneStatusAction(_previous: ProjectFormState, formData: FormData) {
  return runChange("milestoneStatus", formData);
}
export async function addTaskAction(_previous: ProjectFormState, formData: FormData) {
  return runChange("task", formData);
}
export async function updateTaskStatusAction(_previous: ProjectFormState, formData: FormData) {
  return runChange("taskStatus", formData);
}
export async function addDeliverableAction(_previous: ProjectFormState, formData: FormData) {
  return runChange("deliverable", formData);
}
export async function removeDeliverableAction(_previous: ProjectFormState, formData: FormData) {
  return runChange("removeDeliverable", formData);
}
export async function addProjectNoteAction(_previous: ProjectFormState, formData: FormData) {
  return runChange("note", formData);
}
