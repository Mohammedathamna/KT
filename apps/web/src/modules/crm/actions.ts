"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { requestContextFromHeaders } from "@/lib/request-context";
import { currentRequestContext, ForbiddenError, requireAdminAction } from "@/modules/identity";
import {
  addNoteToLead,
  assignLead,
  changeLeadStatus,
  type LeadFormResult,
  type LeadUpdateResult,
  setLeadFollowUp,
  submitLeadForm,
} from "./service";

/** Server actions of the CRM module: thin wrappers that pass the request to the service. */

/** Form fields given back after a failed submission, so the visitor does not retype them. */
const echoedFields = ["requestType", "name", "email", "phone", "businessName", "businessType", "country", "message", "consent"] as const;
export type LeadFormValues = Partial<Record<(typeof echoedFields)[number], string>>;

export type LeadFormState = (LeadFormResult & { values?: LeadFormValues }) | { status: "idle"; values?: LeadFormValues };

export async function submitLeadFormAction(_previous: LeadFormState, formData: FormData): Promise<LeadFormState> {
  const context = requestContextFromHeaders(await headers());
  const result = await submitLeadForm(Object.fromEntries(formData.entries()), context);
  if (result.status === "sent") return result;
  const values: LeadFormValues = {};
  for (const field of echoedFields) {
    const value = formData.get(field);
    if (typeof value === "string") values[field] = value.slice(0, 4000);
  }
  return { ...result, values };
}

export type LeadUpdateState = LeadUpdateResult | { status: "idle" } | { status: "forbidden" };

type AdminUpdate = (
  actor: Awaited<ReturnType<typeof requireAdminAction>>,
  values: Record<string, FormDataEntryValue>,
) => Promise<LeadUpdateResult>;

async function runAdminUpdate(formData: FormData, update: AdminUpdate): Promise<LeadUpdateState> {
  let actor;
  try {
    actor = await requireAdminAction("crm.write");
  } catch {
    return { status: "forbidden" };
  }
  const values = Object.fromEntries(formData.entries());
  try {
    const result = await update(actor, values);
    if (result.status === "saved" && typeof values.leadId === "string") {
      revalidatePath(`/admin/leads/${values.leadId}`);
      revalidatePath("/admin/leads");
    }
    return result;
  } catch (error) {
    if (error instanceof ForbiddenError) return { status: "forbidden" };
    throw error;
  }
}

export async function changeLeadStatusAction(_previous: LeadUpdateState, formData: FormData): Promise<LeadUpdateState> {
  const context = await currentRequestContext();
  return runAdminUpdate(formData, (actor, values) => changeLeadStatus(actor, values, context));
}

export async function addLeadNoteAction(_previous: LeadUpdateState, formData: FormData): Promise<LeadUpdateState> {
  return runAdminUpdate(formData, (actor, values) => addNoteToLead(actor, values));
}

export async function assignLeadAction(_previous: LeadUpdateState, formData: FormData): Promise<LeadUpdateState> {
  const context = await currentRequestContext();
  return runAdminUpdate(formData, (actor, values) => assignLead(actor, values, context));
}

export async function setLeadFollowUpAction(_previous: LeadUpdateState, formData: FormData): Promise<LeadUpdateState> {
  const context = await currentRequestContext();
  return runAdminUpdate(formData, (actor, values) => setLeadFollowUp(actor, values, context));
}
