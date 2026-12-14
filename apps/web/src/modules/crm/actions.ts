"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { logger } from "@/lib/logger";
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
import type { FieldErrors } from "./proposal-rules";
import { convertLeadToCustomer, saveProposal, setProposalStatus } from "./proposals";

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

// Proposals and conversion (decision 0015) -----------------------------------------------

const log = logger.child({ component: "crm" });

function textValues(formData: FormData): Record<string, string> {
  return Object.fromEntries([...formData.entries()].flatMap(([key, value]) => (typeof value === "string" ? [[key, value.slice(0, 10000)]] : [])));
}

async function crmWriter() {
  try {
    return await requireAdminAction("crm.write");
  } catch {
    return null;
  }
}

export type ProposalFormState =
  | { status: "idle" }
  | { status: "saved"; values: Record<string, string> }
  | { status: "invalid"; errors: FieldErrors; values: Record<string, string> }
  | { status: "forbidden" | "notFound" | "notEditable" | "error" };

export async function saveProposalAction(_previous: ProposalFormState, formData: FormData): Promise<ProposalFormState> {
  const actor = await crmWriter();
  if (!actor) return { status: "forbidden" };
  const values = textValues(formData);
  const target = values.proposalId ? { proposalId: values.proposalId } : { leadId: values.leadId ?? "" };
  let result;
  try {
    result = await saveProposal(actor, target, values, await currentRequestContext());
  } catch (error) {
    if (error instanceof ForbiddenError) return { status: "forbidden" };
    log.error({ err: error }, "proposal save failed");
    return { status: "error" };
  }
  if (result.status === "invalid") return { status: "invalid", errors: result.errors, values };
  if (result.status !== "saved") return { status: result.status };
  revalidatePath(`/admin/proposals/${result.id}`);
  if (values.leadId) revalidatePath(`/admin/leads/${values.leadId}`);
  // A new proposal continues on its own page.
  if (!values.proposalId) redirect(`/admin/proposals/${result.id}`);
  return { status: "saved", values };
}

export type ProposalStatusState = { status: "idle" | "saved" | "invalid" | "notFound" | "notAllowed" | "forbidden" | "error" };

export async function changeProposalStatusAction(_previous: ProposalStatusState, formData: FormData): Promise<ProposalStatusState> {
  const actor = await crmWriter();
  if (!actor) return { status: "forbidden" };
  const values = textValues(formData);
  try {
    const status = await setProposalStatus(actor, values, await currentRequestContext());
    if (status === "saved") {
      revalidatePath(`/admin/proposals/${values.proposalId}`);
      if (values.leadId) revalidatePath(`/admin/leads/${values.leadId}`);
      revalidatePath("/admin/leads");
    }
    return { status };
  } catch (error) {
    if (error instanceof ForbiddenError) return { status: "forbidden" };
    log.error({ err: error }, "proposal status change failed");
    return { status: "error" };
  }
}

export type ConversionState =
  | { status: "idle" | "converted" | "notFound" | "notWon" | "alreadyConverted" | "forbidden" | "error" }
  | { status: "invalid"; errors: FieldErrors; values: Record<string, string> };

export async function convertLeadAction(_previous: ConversionState, formData: FormData): Promise<ConversionState> {
  const actor = await crmWriter();
  if (!actor) return { status: "forbidden" };
  const values = textValues(formData);
  const leadId = values.leadId ?? "";
  try {
    const result = await convertLeadToCustomer(actor, leadId, values, await currentRequestContext());
    if (result.status === "invalid") return { status: "invalid", errors: result.errors, values };
    if (result.status === "converted") {
      revalidatePath(`/admin/leads/${leadId}`);
      return { status: "converted" };
    }
    return { status: result.status };
  } catch (error) {
    if (error instanceof ForbiddenError) return { status: "forbidden" };
    log.error({ err: error }, "lead conversion failed");
    return { status: "error" };
  }
}
