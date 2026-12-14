import { z } from "zod";
import type { RequestContext } from "@/lib/request-context";
import { type AdminActor, assertPermission } from "@/modules/identity";
import { type FieldErrors, readCaseStudyForm, readInsightForm, readServiceForm } from "./admin-form";
import {
  findCaseStudyForEdit,
  findInsightForEdit,
  findServiceForEdit,
  listCaseStudiesForAdmin,
  listInsightsForAdmin,
  listServicesForAdmin,
  saveCaseStudy,
  saveInsight,
  saveService,
} from "./admin-repository";
import { serviceKeys } from "./service-copy";

/** Content management (decision 0014). Every function checks `content.write` first. */

export type ContentSaveResult =
  | { status: "saved"; id: string }
  | { status: "invalid"; errors: FieldErrors }
  | { status: "notFound" };

const isUuid = (value: string) => z.uuid().safeParse(value).success;

export async function listContentForAdmin(actor: AdminActor) {
  assertPermission(actor, "content.write");
  const [caseStudies, insights, rows] = await Promise.all([listCaseStudiesForAdmin(), listInsightsForAdmin(), listServicesForAdmin()]);
  // Every fixed service is listed, also before the seed has created its row.
  const services = serviceKeys.map((key) => {
    const row = rows.find((candidate) => candidate.key === key);
    return { key, updatedAt: row?.updatedAt ?? null, translations: row?.translations ?? [] };
  });
  return { caseStudies, insights, services };
}

export async function getCaseStudyForEdit(actor: AdminActor, id: string) {
  assertPermission(actor, "content.write");
  return isUuid(id) ? findCaseStudyForEdit(id) : null;
}

export async function getInsightForEdit(actor: AdminActor, id: string) {
  assertPermission(actor, "content.write");
  return isUuid(id) ? findInsightForEdit(id) : null;
}

/** A fixed service key, with its stored row when there is one (saving creates it). */
export async function getServiceForEdit(actor: AdminActor, key: string) {
  assertPermission(actor, "content.write");
  const serviceKey = serviceKeys.find((candidate) => candidate === key);
  if (!serviceKey) return null;
  const row = await findServiceForEdit(serviceKey);
  return { key: serviceKey, updatedAt: row?.updatedAt ?? null };
}

export async function saveCaseStudyFromForm(actor: AdminActor, id: string | null, values: Record<string, unknown>, context: RequestContext): Promise<ContentSaveResult> {
  assertPermission(actor, "content.write");
  if (id !== null && !isUuid(id)) return { status: "notFound" };
  const form = readCaseStudyForm(values, new Date());
  if (!form.ok) return { status: "invalid", errors: form.errors };
  const outcome = await saveCaseStudy(id, form.data, actor.userId, context);
  if (outcome.status === "slugTaken") return { status: "invalid", errors: { [outcome.locale ? `${outcome.locale}.slug` : "form"]: "slugTaken" } };
  return outcome;
}

export async function saveInsightFromForm(actor: AdminActor, id: string | null, values: Record<string, unknown>, context: RequestContext): Promise<ContentSaveResult> {
  assertPermission(actor, "content.write");
  if (id !== null && !isUuid(id)) return { status: "notFound" };
  const form = readInsightForm(values, new Date());
  if (!form.ok) return { status: "invalid", errors: form.errors };
  const outcome = await saveInsight(id, form.data, actor.userId, context);
  if (outcome.status === "slugTaken") return { status: "invalid", errors: { [outcome.locale ? `${outcome.locale}.slug` : "form"]: "slugTaken" } };
  return outcome;
}

export async function saveServiceFromForm(actor: AdminActor, key: string, values: Record<string, unknown>, context: RequestContext): Promise<ContentSaveResult> {
  assertPermission(actor, "content.write");
  if (!(serviceKeys as readonly string[]).includes(key)) return { status: "notFound" };
  const form = readServiceForm(values);
  if (!form.ok) return { status: "invalid", errors: form.errors };
  await saveService(key, form.data, actor.userId, context);
  return { status: "saved", id: key };
}
