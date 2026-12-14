import { logger } from "@/lib/logger";
import { consumeRateLimit, rateLimits } from "@/lib/rate-limit";
import type { RequestContext } from "@/lib/request-context";
import { verifyTurnstile } from "@/lib/turnstile";
import { type AdminActor, assertPermission } from "@/modules/identity";
import { enqueueNewLeadNotification } from "@/modules/notifications";
import {
  addLeadNote,
  countLeadsByStatus,
  createLeadFromForm,
  findLeadById,
  findLeads,
  updateLeadAssignee,
  updateLeadFollowUp,
  updateLeadStatus,
} from "./repository";
import { followUpDateToUtc, HONEYPOT_FIELD, isHoneypotFilled, LEADS_PAGE_SIZE, leadSourceFor } from "./rules";
import {
  type LeadFormField,
  leadAssignmentSchema,
  leadFollowUpSchema,
  leadFormSchema,
  type LeadListQuery,
  leadNoteSchema,
  leadStatusChangeSchema,
} from "./schemas";

/** CRM business logic (no React, no HTTP). Admin functions check the actor's permission first. */

const log = logger.child({ component: "crm" });

export type LeadFormResult =
  | { status: "sent" }
  | { status: "invalid"; fields: LeadFormField[] }
  | { status: "rate-limited" }
  | { status: "bot-check-failed" }
  | { status: "error" };

/** Handles a submission of the Contact page form (decision 0011). */
export async function submitLeadForm(
  values: Record<string, FormDataEntryValue | null>,
  context: RequestContext,
): Promise<LeadFormResult> {
  // Bots that fill the hidden field get the same answer as people, and nothing is saved.
  if (isHoneypotFilled(values[HONEYPOT_FIELD])) {
    log.info("form submission dropped by the honeypot");
    return { status: "sent" };
  }

  const limit = await consumeRateLimit(`form:ip:${context.ip ?? "unknown"}`, rateLimits.publicFormPerIp);
  if (!limit.allowed) return { status: "rate-limited" };

  const token = values["cf-turnstile-response"];
  if (!(await verifyTurnstile(typeof token === "string" ? token : null, context.ip))) {
    return { status: "bot-check-failed" };
  }

  const parsed = leadFormSchema.safeParse(values);
  if (!parsed.success) {
    const fields = [...new Set(parsed.error.issues.map((issue) => String(issue.path[0]) as LeadFormField))];
    return { status: "invalid", fields };
  }

  try {
    const lead = await createLeadFromForm(parsed.data, leadSourceFor(parsed.data.requestType), context);
    log.info({ leadId: lead.id, source: lead.source }, "lead created");
    await enqueueNewLeadNotification({
      leadId: lead.id,
      source: lead.source,
      businessType: lead.businessType,
      locale: lead.locale,
    });
    return { status: "sent" };
  } catch (error) {
    log.error({ err: error }, "could not save a lead");
    return { status: "error" };
  }
}

export async function listLeads(actor: AdminActor, query: LeadListQuery) {
  assertPermission(actor, "crm.read");
  const { total, leads } = await findLeads(query);
  return { total, leads, page: query.page, pageCount: Math.max(1, Math.ceil(total / LEADS_PAGE_SIZE)) };
}

export async function getLeadCountsByStatus(actor: AdminActor) {
  assertPermission(actor, "crm.read");
  return countLeadsByStatus();
}

export async function getLeadDetail(actor: AdminActor, leadId: string) {
  assertPermission(actor, "crm.read");
  const id = leadStatusChangeSchema.shape.leadId.safeParse(leadId);
  if (!id.success) return null;
  return findLeadById(id.data);
}

export type LeadUpdateResult = { status: "saved" } | { status: "invalid" } | { status: "error" };

async function runUpdate(work: () => Promise<void>): Promise<LeadUpdateResult> {
  try {
    await work();
    return { status: "saved" };
  } catch (error) {
    log.error({ err: error }, "lead update failed");
    return { status: "error" };
  }
}

export async function changeLeadStatus(actor: AdminActor, values: unknown, context: RequestContext): Promise<LeadUpdateResult> {
  assertPermission(actor, "crm.write");
  const parsed = leadStatusChangeSchema.safeParse(values);
  if (!parsed.success) return { status: "invalid" };
  const { leadId, status, lostReason } = parsed.data;
  return runUpdate(() => updateLeadStatus(leadId, status, lostReason, actor.userId, context));
}

export async function addNoteToLead(actor: AdminActor, values: unknown): Promise<LeadUpdateResult> {
  assertPermission(actor, "crm.write");
  const parsed = leadNoteSchema.safeParse(values);
  if (!parsed.success) return { status: "invalid" };
  return runUpdate(() => addLeadNote(parsed.data.leadId, parsed.data.body, actor.userId));
}

export async function assignLead(actor: AdminActor, values: unknown, context: RequestContext): Promise<LeadUpdateResult> {
  assertPermission(actor, "crm.write");
  const parsed = leadAssignmentSchema.safeParse(values);
  if (!parsed.success) return { status: "invalid" };
  return runUpdate(() => updateLeadAssignee(parsed.data.leadId, parsed.data.assigneeId ?? null, actor.userId, context));
}

export async function setLeadFollowUp(actor: AdminActor, values: unknown, context: RequestContext): Promise<LeadUpdateResult> {
  assertPermission(actor, "crm.write");
  const parsed = leadFollowUpSchema.safeParse(values);
  if (!parsed.success) return { status: "invalid" };
  return runUpdate(() => updateLeadFollowUp(parsed.data.leadId, followUpDateToUtc(parsed.data.date), actor.userId, context));
}
