import { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/lib/db";
import type { RequestContext } from "@/lib/request-context";
import { recordAudit } from "@/modules/audit";
import type { LeadStatus, ProposalStatus } from "./constants";
import { type ConversionInput, leadStatusAfterProposal, nextProposalStatuses, type ProposalInput } from "./proposal-rules";

/**
 * Database access for proposals and lead conversion (decision 0015). Each change, its lead
 * history entry and its audit entries are written in one transaction.
 */

export function findLeadForProposal(leadId: string) {
  return getDb().lead.findUnique({
    where: { id: leadId },
    select: {
      id: true,
      locale: true,
      businessName: true,
      contacts: { where: { isPrimary: true }, take: 1, select: { name: true } },
    },
  });
}

export function findProposalById(id: string) {
  return getDb().proposal.findUnique({
    where: { id },
    include: {
      lead: {
        select: { id: true, businessName: true, contacts: { where: { isPrimary: true }, take: 1, select: { name: true } } },
      },
      createdBy: { select: { name: true } },
    },
  });
}

function scopeJson(input: ProposalInput): Prisma.InputJsonObject {
  return { summary: input.scope.summary, items: input.scope.items, notes: input.scope.notes };
}

export async function createProposal(leadId: string, input: ProposalInput, actorId: string, context: RequestContext) {
  return getDb().$transaction(async (tx) => {
    const lead = await tx.lead.findUnique({ where: { id: leadId }, select: { id: true, organization: { select: { id: true } } } });
    if (!lead) return null;
    const proposal = await tx.proposal.create({
      data: {
        leadId,
        organizationId: lead.organization?.id ?? null,
        locale: input.locale,
        title: input.title,
        scope: scopeJson(input),
        amountMinor: input.amountMinor,
        currency: input.currency,
        validUntil: input.validUntil,
        createdById: actorId,
      },
      select: { id: true },
    });
    await recordAudit(
      { actorId, action: "proposal.created", targetType: "Proposal", targetId: proposal.id, metadata: { leadId }, context },
      tx,
    );
    return proposal;
  });
}

export type ProposalChange = "saved" | "notFound" | "notEditable";

export async function updateProposal(id: string, input: ProposalInput, actorId: string, context: RequestContext): Promise<ProposalChange> {
  return getDb().$transaction(async (tx) => {
    // Only a draft changes: the condition is part of the update, so a concurrent "sent" wins.
    const { count } = await tx.proposal.updateMany({
      where: { id, status: "DRAFT" },
      data: {
        locale: input.locale,
        title: input.title,
        scope: scopeJson(input),
        amountMinor: input.amountMinor,
        currency: input.currency,
        validUntil: input.validUntil,
      },
    });
    if (count === 0) return (await tx.proposal.findUnique({ where: { id }, select: { id: true } })) ? "notEditable" : "notFound";
    await recordAudit({ actorId, action: "proposal.updated", targetType: "Proposal", targetId: id, context }, tx);
    return "saved";
  });
}

export type ProposalStatusChange = "saved" | "notFound" | "notAllowed";

export async function changeProposalStatus(
  id: string,
  status: ProposalStatus,
  actorId: string,
  context: RequestContext,
  now = new Date(),
): Promise<ProposalStatusChange> {
  return getDb().$transaction(async (tx) => {
    const proposal = await tx.proposal.findUnique({
      where: { id },
      select: { id: true, status: true, title: true, leadId: true, lead: { select: { status: true } } },
    });
    if (!proposal) return "notFound";
    if (!nextProposalStatuses(proposal.status).includes(status)) return "notAllowed";

    const { count } = await tx.proposal.updateMany({
      where: { id, status: proposal.status },
      data: { status, ...(status === "SENT" ? { sentAt: now } : { decidedAt: now }) },
    });
    if (count === 0) return "notAllowed";

    const metadata = { from: proposal.status, to: status };
    await recordAudit({ actorId, action: "proposal.status_changed", targetType: "Proposal", targetId: id, metadata, context }, tx);
    await tx.activity.create({
      data: {
        leadId: proposal.leadId,
        type: "SYSTEM",
        body: "",
        authorId: actorId,
        metadata: { event: "proposal_status", proposalId: id, title: proposal.title, status },
      },
    });

    const leadStatus = leadStatusAfterProposal(status, proposal.lead.status as LeadStatus);
    if (leadStatus) {
      await tx.lead.update({ where: { id: proposal.leadId }, data: { status: leadStatus, lostReason: null } });
      const change = { from: proposal.lead.status, to: leadStatus, proposalId: id };
      await tx.activity.create({ data: { leadId: proposal.leadId, type: "STATUS_CHANGE", body: "", authorId: actorId, metadata: change } });
      await recordAudit(
        { actorId, action: "lead.status_changed", targetType: "Lead", targetId: proposal.leadId, metadata: change, context },
        tx,
      );
    }
    return "saved";
  });
}

export type ConversionResult =
  | { status: "converted"; organizationId: string }
  | { status: "notFound" }
  | { status: "notWon" }
  | { status: "alreadyConverted" };

function isConversionRace(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002" &&
    JSON.stringify(error.meta ?? {}).includes("convertedFromLeadId")
  );
}

/**
 * Converts a won lead into a customer organization and moves its websites, assessments and
 * proposals to it. `leadId` stays on every record for history.
 */
export async function convertLead(leadId: string, input: ConversionInput, actorId: string, context: RequestContext): Promise<ConversionResult> {
  try {
    return await getDb().$transaction(async (tx) => {
      const lead = await tx.lead.findUnique({ where: { id: leadId }, select: { status: true, organization: { select: { id: true } } } });
      if (!lead) return { status: "notFound" } as const;
      if (lead.organization) return { status: "alreadyConverted" } as const;
      if (lead.status !== "WON") return { status: "notWon" } as const;

      const organization = await tx.organization.create({
        data: { name: input.name, country: input.country, defaultLocale: input.defaultLocale, type: "CUSTOMER", convertedFromLeadId: leadId },
        select: { id: true },
      });
      const organizationId = organization.id;
      const unowned = { leadId, organizationId: null };
      const [websites, assessments, proposals] = await Promise.all([
        tx.website.findMany({ where: unowned, select: { id: true } }),
        tx.assessment.findMany({ where: unowned, select: { id: true } }),
        tx.proposal.findMany({ where: unowned, select: { id: true } }),
      ]);
      const ids = (rows: { id: string }[]) => rows.map((row) => row.id);
      await tx.website.updateMany({ where: { id: { in: ids(websites) } }, data: { organizationId } });
      await tx.assessment.updateMany({ where: { id: { in: ids(assessments) } }, data: { organizationId } });
      await tx.proposal.updateMany({ where: { id: { in: ids(proposals) } }, data: { organizationId } });

      const counts = { websites: websites.length, assessments: assessments.length, proposals: proposals.length };
      await recordAudit(
        { actorId, action: "lead.converted", targetType: "Lead", targetId: leadId, metadata: { organizationId, ...counts }, context },
        tx,
      );
      await recordAudit(
        { actorId, action: "organization.created", targetType: "Organization", targetId: organizationId, metadata: { convertedFromLeadId: leadId }, context },
        tx,
      );
      const moved = { fromLeadId: leadId, toOrganizationId: organizationId };
      const ownership = [
        ...websites.map((row) => ({ targetType: "Website" as const, targetId: row.id })),
        ...assessments.map((row) => ({ targetType: "Assessment" as const, targetId: row.id })),
        ...proposals.map((row) => ({ targetType: "Proposal" as const, targetId: row.id })),
      ];
      for (const target of ownership) {
        await recordAudit({ actorId, action: "ownership.changed", ...target, metadata: moved, context }, tx);
      }
      await tx.activity.create({
        data: { leadId, type: "SYSTEM", body: "", authorId: actorId, metadata: { event: "converted", organizationId, name: input.name } },
      });
      return { status: "converted", organizationId } as const;
    });
  } catch (error) {
    if (isConversionRace(error)) return { status: "alreadyConverted" };
    throw error;
  }
}
