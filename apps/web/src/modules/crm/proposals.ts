import { z } from "zod";
import { logger } from "@/lib/logger";
import type { RequestContext } from "@/lib/request-context";
import { type AdminActor, assertPermission } from "@/modules/identity";
import { proposalStatuses } from "./constants";
import {
  changeProposalStatus,
  convertLead,
  createProposal,
  findLeadForProposal,
  findProposalById,
  updateProposal,
} from "./proposal-repository";
import { type FieldErrors, readConversionForm, readProposalForm } from "./proposal-rules";

/** Proposals and lead conversion in the admin (decision 0015). Every function checks the permission first. */

const log = logger.child({ component: "crm" });
const uuid = z.uuid();

export async function getLeadForNewProposal(actor: AdminActor, leadId: string) {
  assertPermission(actor, "crm.write");
  const id = uuid.safeParse(leadId);
  return id.success ? findLeadForProposal(id.data) : null;
}

export async function getProposal(actor: AdminActor, proposalId: string) {
  assertPermission(actor, "crm.read");
  const id = uuid.safeParse(proposalId);
  return id.success ? findProposalById(id.data) : null;
}

export type ProposalSaveResult =
  | { status: "saved"; id: string }
  | { status: "invalid"; errors: FieldErrors }
  | { status: "notFound" | "notEditable" };

/** Creates a proposal for a lead (no `proposalId`) or edits a draft. */
export async function saveProposal(
  actor: AdminActor,
  target: { leadId: string } | { proposalId: string },
  values: Record<string, unknown>,
  context: RequestContext,
  now = new Date(),
): Promise<ProposalSaveResult> {
  assertPermission(actor, "crm.write");
  const form = readProposalForm(values, now);
  if (!form.ok) return { status: "invalid", errors: form.errors };
  if ("leadId" in target) {
    const leadId = uuid.safeParse(target.leadId);
    if (!leadId.success) return { status: "notFound" };
    const created = await createProposal(leadId.data, form.data, actor.userId, context);
    if (!created) return { status: "notFound" };
    log.info({ proposalId: created.id }, "proposal created");
    return { status: "saved", id: created.id };
  }
  const id = uuid.safeParse(target.proposalId);
  if (!id.success) return { status: "notFound" };
  const result = await updateProposal(id.data, form.data, actor.userId, context);
  return result === "saved" ? { status: "saved", id: id.data } : { status: result };
}

const statusChangeSchema = z.object({ proposalId: uuid, status: z.enum(proposalStatuses) });

export async function setProposalStatus(actor: AdminActor, values: unknown, context: RequestContext) {
  assertPermission(actor, "crm.write");
  const parsed = statusChangeSchema.safeParse(values);
  if (!parsed.success) return "invalid" as const;
  return changeProposalStatus(parsed.data.proposalId, parsed.data.status, actor.userId, context);
}

export type ConversionFormResult =
  | { status: "converted"; organizationId: string }
  | { status: "invalid"; errors: FieldErrors }
  | { status: "notFound" | "notWon" | "alreadyConverted" };

export async function convertLeadToCustomer(
  actor: AdminActor,
  leadId: string,
  values: Record<string, unknown>,
  context: RequestContext,
): Promise<ConversionFormResult> {
  assertPermission(actor, "crm.write");
  const id = uuid.safeParse(leadId);
  if (!id.success) return { status: "notFound" };
  const form = readConversionForm(values);
  if (!form.ok) return { status: "invalid", errors: form.errors };
  const result = await convertLead(id.data, form.data, actor.userId, context);
  if (result.status === "converted") log.info({ leadId: id.data, organizationId: result.organizationId }, "lead converted");
  return result;
}
