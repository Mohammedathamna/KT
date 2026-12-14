"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { logger } from "@/lib/logger";
import { currentRequestContext, requireAdminAction } from "@/modules/identity";
import type { FieldErrors } from "./admin-form";
import { saveCaseStudyFromForm, saveInsightFromForm, saveServiceFromForm } from "./admin";

/** Server actions for content management (decision 0014): thin wrappers around admin.ts. */

const log = logger.child({ component: "content" });

export type ContentFormState =
  | { status: "idle" }
  | { status: "saved"; values: Record<string, string> }
  | { status: "invalid"; errors: FieldErrors; values: Record<string, string> }
  | { status: "forbidden" | "notFound" | "error" };

type Save = (
  actor: Awaited<ReturnType<typeof requireAdminAction>>,
  values: Record<string, FormDataEntryValue>,
  context: Awaited<ReturnType<typeof currentRequestContext>>,
) => ReturnType<typeof saveInsightFromForm>;

async function run(formData: FormData, save: Save, adminPath: (id: string) => string, created: boolean): Promise<ContentFormState> {
  let actor;
  try {
    actor = await requireAdminAction("content.write");
  } catch {
    return { status: "forbidden" };
  }
  const values = Object.fromEntries(formData.entries());
  let result;
  try {
    result = await save(actor, values, await currentRequestContext());
  } catch (error) {
    log.error({ err: error }, "content save failed");
    return { status: "error" };
  }
  // The form shows these values again after the action (React resets a form to its defaults).
  const echoed = Object.fromEntries(Object.entries(values).flatMap(([key, value]) => (typeof value === "string" ? [[key, value.slice(0, 20000)]] : [])));
  if (result.status === "invalid") return { status: "invalid", errors: result.errors, values: echoed };
  if (result.status === "notFound") return { status: "notFound" };
  revalidatePath("/admin/content", "layout");
  // A new item continues on its own edit page.
  if (created) redirect(adminPath(result.id));
  return { status: "saved", values: echoed };
}

function idOf(formData: FormData): string | null {
  const id = formData.get("id");
  return typeof id === "string" && id ? id : null;
}

export async function saveCaseStudyAction(_previous: ContentFormState, formData: FormData): Promise<ContentFormState> {
  const id = idOf(formData);
  return run(formData, (actor, values, context) => saveCaseStudyFromForm(actor, id, values, context), (newId) => `/admin/content/case-studies/${newId}`, id === null);
}

export async function saveInsightAction(_previous: ContentFormState, formData: FormData): Promise<ContentFormState> {
  const id = idOf(formData);
  return run(formData, (actor, values, context) => saveInsightFromForm(actor, id, values, context), (newId) => `/admin/content/insights/${newId}`, id === null);
}

export async function saveServiceAction(_previous: ContentFormState, formData: FormData): Promise<ContentFormState> {
  const key = formData.get("key");
  return run(formData, (actor, values, context) => saveServiceFromForm(actor, typeof key === "string" ? key : "", values, context), () => "", false);
}
