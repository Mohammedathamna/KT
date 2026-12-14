import type { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/lib/db";
import type { RequestContext } from "@/lib/request-context";
import { recordAudit } from "@/modules/audit";
import { LEADS_PAGE_SIZE, type LeadSourceFromForm } from "./rules";
import type { LeadFormInput, LeadListQuery, LeadStatus } from "./schemas";

/**
 * Database access for the CRM module. Every change and its activity and audit entries are
 * written in one transaction.
 */

export async function createLeadFromForm(input: LeadFormInput, source: LeadSourceFromForm, context: RequestContext) {
  return getDb().$transaction(async (tx) => {
    const lead = await tx.lead.create({
      data: {
        source,
        businessName: input.businessName ?? null,
        businessType: input.businessType,
        country: input.country ?? null,
        locale: input.locale,
        objective: input.message,
        consentAt: new Date(),
        contacts: {
          create: { name: input.name, email: input.email, phone: input.phone ?? null, isPrimary: true },
        },
        activities: { create: { type: "SYSTEM", body: "", metadata: { event: "created", source } } },
      },
      select: { id: true, source: true, businessType: true, locale: true },
    });
    await recordAudit(
      { actorId: null, action: "lead.created", targetType: "Lead", targetId: lead.id, metadata: { source }, context },
      tx,
    );
    return lead;
  });
}

function listWhere(query: LeadListQuery): Prisma.LeadWhereInput {
  const where: Prisma.LeadWhereInput = {};
  if (query.status) where.status = query.status;
  if (query.q) {
    where.OR = [
      { businessName: { contains: query.q, mode: "insensitive" } },
      { contacts: { some: { name: { contains: query.q, mode: "insensitive" } } } },
      { contacts: { some: { email: { contains: query.q.toLowerCase() } } } },
    ];
  }
  return where;
}

export async function findLeads(query: LeadListQuery) {
  const where = listWhere(query);
  const [total, leads] = await getDb().$transaction([
    getDb().lead.count({ where }),
    getDb().lead.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (query.page - 1) * LEADS_PAGE_SIZE,
      take: LEADS_PAGE_SIZE,
      select: {
        id: true,
        status: true,
        source: true,
        businessName: true,
        businessType: true,
        createdAt: true,
        nextFollowUpAt: true,
        assignedTo: { select: { name: true } },
        contacts: { where: { isPrimary: true }, take: 1, select: { name: true } },
      },
    }),
  ]);
  return { total, leads };
}

export function findLeadById(id: string) {
  return getDb().lead.findUnique({
    where: { id },
    include: {
      assignedTo: { select: { id: true, name: true } },
      contacts: { orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }] },
      activities: { orderBy: { occurredAt: "desc" }, take: 100, include: { author: { select: { name: true } } } },
      proposals: {
        orderBy: { createdAt: "desc" },
        select: { id: true, title: true, status: true, amountMinor: true, currency: true, validUntil: true },
      },
      organization: { select: { id: true, name: true } },
    },
  });
}

/** Number of leads in each status (admin overview). */
export async function countLeadsByStatus() {
  const rows = await getDb().lead.groupBy({ by: ["status"], _count: { _all: true } });
  return Object.fromEntries(rows.map((row) => [row.status, row._count._all])) as Partial<Record<LeadStatus, number>>;
}

export class LeadNotFoundError extends Error {
  constructor() {
    super("Lead not found");
    this.name = "LeadNotFoundError";
  }
}

async function currentLead(tx: Prisma.TransactionClient, leadId: string) {
  const lead = await tx.lead.findUnique({
    where: { id: leadId },
    select: { id: true, status: true, assignedToId: true, nextFollowUpAt: true },
  });
  if (!lead) throw new LeadNotFoundError();
  return lead;
}

export async function updateLeadStatus(
  leadId: string,
  status: LeadStatus,
  lostReason: string | undefined,
  actorId: string,
  context: RequestContext,
) {
  await getDb().$transaction(async (tx) => {
    const lead = await currentLead(tx, leadId);
    if (lead.status === status) return;
    await tx.lead.update({ where: { id: leadId }, data: { status, lostReason: status === "LOST" ? (lostReason ?? null) : null } });
    const metadata = { from: lead.status, to: status, ...(status === "LOST" && lostReason ? { lostReason } : {}) };
    await tx.activity.create({ data: { leadId, type: "STATUS_CHANGE", body: "", authorId: actorId, metadata } });
    await recordAudit({ actorId, action: "lead.status_changed", targetType: "Lead", targetId: leadId, metadata, context }, tx);
  });
}

export async function addLeadNote(leadId: string, body: string, actorId: string) {
  await getDb().$transaction(async (tx) => {
    await currentLead(tx, leadId);
    await tx.activity.create({ data: { leadId, type: "NOTE", body, authorId: actorId } });
    await tx.lead.update({ where: { id: leadId }, data: { updatedAt: new Date() } });
  });
}

export async function updateLeadAssignee(leadId: string, assigneeId: string | null, actorId: string, context: RequestContext) {
  await getDb().$transaction(async (tx) => {
    const lead = await currentLead(tx, leadId);
    if (lead.assignedToId === assigneeId) return;
    if (assigneeId) {
      const assignee = await tx.user.findFirst({
        where: { id: assigneeId, platformRole: { not: null }, disabledAt: null },
        select: { id: true },
      });
      if (!assignee) throw new LeadNotFoundError();
    }
    await tx.lead.update({ where: { id: leadId }, data: { assignedToId: assigneeId } });
    const metadata = { from: lead.assignedToId, to: assigneeId };
    await recordAudit({ actorId, action: "lead.assigned", targetType: "Lead", targetId: leadId, metadata, context }, tx);
  });
}

export async function updateLeadFollowUp(leadId: string, nextFollowUpAt: Date | null, actorId: string, context: RequestContext) {
  await getDb().$transaction(async (tx) => {
    const lead = await currentLead(tx, leadId);
    if ((lead.nextFollowUpAt?.getTime() ?? null) === (nextFollowUpAt?.getTime() ?? null)) return;
    await tx.lead.update({ where: { id: leadId }, data: { nextFollowUpAt } });
    const metadata = { from: lead.nextFollowUpAt?.toISOString() ?? null, to: nextFollowUpAt?.toISOString() ?? null };
    await recordAudit({ actorId, action: "lead.follow_up_changed", targetType: "Lead", targetId: leadId, metadata, context }, tx);
  });
}
