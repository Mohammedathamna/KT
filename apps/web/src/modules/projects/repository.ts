import type { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/lib/db";
import type { RequestContext } from "@/lib/request-context";
import { recordAudit } from "@/modules/audit";
import { PROJECTS_PAGE_SIZE } from "./constants";
import {
  activeProjectStatuses,
  completedAtFor,
  type DeliverableInput,
  type MilestoneInput,
  type MilestoneStatusChange,
  type ProjectInput,
  type ProjectListQuery,
  type TaskInput,
  type TaskStatusChange,
} from "./rules";

/**
 * Database access for projects (decision 0015). Each change and its audit entry are written
 * in one transaction. Child records are always looked up together with their project, so an
 * id from another project is treated as not found.
 */

type Tx = Prisma.TransactionClient;
const openTasks = { tasks: { where: { status: { not: "DONE" as const } } } };

export async function findProjects(query: ProjectListQuery) {
  const where: Prisma.ProjectWhereInput = query.status ? { status: query.status } : {};
  const [total, projects] = await getDb().$transaction([
    getDb().project.count({ where }),
    getDb().project.findMany({
      where,
      orderBy: { updatedAt: "desc" },
      skip: (query.page - 1) * PROJECTS_PAGE_SIZE,
      take: PROJECTS_PAGE_SIZE,
      select: {
        id: true,
        name: true,
        status: true,
        targetDate: true,
        organization: { select: { name: true } },
        owner: { select: { name: true } },
        _count: { select: openTasks },
      },
    }),
  ]);
  return { total, projects };
}

export function findActiveProjects(take: number) {
  return getDb().project.findMany({
    where: { status: { in: [...activeProjectStatuses] } },
    orderBy: [{ targetDate: { sort: "asc", nulls: "last" } }, { updatedAt: "desc" }],
    take,
    select: {
      id: true,
      name: true,
      status: true,
      targetDate: true,
      organization: { select: { name: true } },
      _count: { select: openTasks },
    },
  });
}

export function countActiveProjects() {
  return getDb().project.count({ where: { status: { in: [...activeProjectStatuses] } } });
}

export function findOrganizationProjects(organizationId: string) {
  return getDb().project.findMany({
    where: { organizationId },
    orderBy: { createdAt: "desc" },
    select: { id: true, name: true, status: true },
  });
}

/** Accepted proposals of an organization: the ones a new project can be based on. */
export function findAcceptedProposals(organizationId: string) {
  return getDb().proposal.findMany({
    where: { organizationId, status: "ACCEPTED" },
    orderBy: { decidedAt: "desc" },
    select: { id: true, title: true },
  });
}

export function findProjectById(id: string) {
  return getDb().project.findUnique({
    where: { id },
    include: {
      organization: { select: { id: true, name: true, convertedFromLeadId: true } },
      proposal: { select: { id: true, title: true } },
      owner: { select: { id: true, name: true } },
      milestones: { orderBy: { order: "asc" } },
      tasks: {
        orderBy: { createdAt: "asc" },
        include: { assignee: { select: { name: true } }, milestone: { select: { title: true } } },
      },
      deliverables: { orderBy: { createdAt: "desc" } },
      notes: { orderBy: { createdAt: "desc" }, take: 100, include: { author: { select: { name: true } } } },
    },
  });
}

async function isTeamMember(tx: Tx, userId: string): Promise<boolean> {
  const user = await tx.user.findFirst({ where: { id: userId, platformRole: { not: null }, disabledAt: null }, select: { id: true } });
  return user !== null;
}

const dateValue = (value: Date | null) => value?.toISOString().slice(0, 10) ?? null;

export type CreateProjectResult = { status: "created"; id: string } | { status: "notFound" | "invalidProposal" | "invalidOwner" };

export async function createProject(
  organizationId: string,
  proposalId: string | null,
  input: ProjectInput,
  actorId: string,
  context: RequestContext,
  now = new Date(),
): Promise<CreateProjectResult> {
  return getDb().$transaction(async (tx) => {
    const organization = await tx.organization.findFirst({ where: { id: organizationId, deletedAt: null }, select: { id: true } });
    if (!organization) return { status: "notFound" };
    if (proposalId) {
      const proposal = await tx.proposal.findFirst({ where: { id: proposalId, organizationId, status: "ACCEPTED" }, select: { id: true } });
      if (!proposal) return { status: "invalidProposal" };
    }
    if (input.ownerId && !(await isTeamMember(tx, input.ownerId))) return { status: "invalidOwner" };
    const project = await tx.project.create({
      data: {
        organizationId,
        proposalId,
        name: input.name,
        status: input.status,
        ownerId: input.ownerId,
        startDate: input.startDate,
        targetDate: input.targetDate,
        completedAt: completedAtFor(input.status, null, now),
      },
      select: { id: true },
    });
    await recordAudit(
      { actorId, action: "project.created", targetType: "Project", targetId: project.id, metadata: { organizationId, proposalId }, context },
      tx,
    );
    return { status: "created", id: project.id };
  });
}

export type ChangeResult = "saved" | "notFound" | "invalidOwner" | "invalidMilestone";

export async function updateProject(id: string, input: ProjectInput, actorId: string, context: RequestContext, now = new Date()): Promise<ChangeResult> {
  return getDb().$transaction(async (tx) => {
    const project = await tx.project.findUnique({
      where: { id },
      select: { name: true, status: true, ownerId: true, startDate: true, targetDate: true, completedAt: true },
    });
    if (!project) return "notFound";
    if (input.ownerId && input.ownerId !== project.ownerId && !(await isTeamMember(tx, input.ownerId))) return "invalidOwner";

    const before = { name: project.name, status: project.status, ownerId: project.ownerId, startDate: dateValue(project.startDate), targetDate: dateValue(project.targetDate) };
    const after = { name: input.name, status: input.status, ownerId: input.ownerId, startDate: dateValue(input.startDate), targetDate: dateValue(input.targetDate) };
    const changed = (Object.keys(after) as (keyof typeof after)[]).filter((key) => before[key] !== after[key]);
    if (changed.length === 0) return "saved";

    await tx.project.update({
      where: { id },
      data: { ...input, completedAt: completedAtFor(input.status, project.completedAt, now) },
    });
    const metadata = Object.fromEntries(changed.map((key) => [key, { from: before[key], to: after[key] }]));
    await recordAudit({ actorId, action: "project.updated", targetType: "Project", targetId: id, metadata, context }, tx);
    return "saved";
  });
}

async function projectExists(tx: Tx, projectId: string) {
  return (await tx.project.findUnique({ where: { id: projectId }, select: { id: true } })) !== null;
}

/** Marks the project as changed, so lists sorted by activity show it first. */
function touch(tx: Tx, projectId: string) {
  return tx.project.update({ where: { id: projectId }, data: { updatedAt: new Date() } });
}

export async function addMilestone(projectId: string, input: MilestoneInput, actorId: string, context: RequestContext): Promise<ChangeResult> {
  return getDb().$transaction(async (tx) => {
    if (!(await projectExists(tx, projectId))) return "notFound";
    const last = await tx.projectMilestone.aggregate({ where: { projectId }, _max: { order: true } });
    const milestone = await tx.projectMilestone.create({
      data: { projectId, title: input.title, dueDate: input.dueDate, order: (last._max.order ?? 0) + 1 },
      select: { id: true },
    });
    await touch(tx, projectId);
    await recordAudit(
      { actorId, action: "project.milestone_added", targetType: "Project", targetId: projectId, metadata: { milestoneId: milestone.id }, context },
      tx,
    );
    return "saved";
  });
}

export async function updateMilestoneStatus(projectId: string, change: MilestoneStatusChange, actorId: string, context: RequestContext): Promise<ChangeResult> {
  return getDb().$transaction(async (tx) => {
    const milestone = await tx.projectMilestone.findFirst({ where: { id: change.itemId, projectId }, select: { status: true } });
    if (!milestone) return "notFound";
    if (milestone.status === change.status) return "saved";
    await tx.projectMilestone.update({ where: { id: change.itemId }, data: { status: change.status } });
    await touch(tx, projectId);
    const metadata = { milestoneId: change.itemId, from: milestone.status, to: change.status };
    await recordAudit({ actorId, action: "project.milestone_updated", targetType: "Project", targetId: projectId, metadata, context }, tx);
    return "saved";
  });
}

export async function addTask(projectId: string, input: TaskInput, actorId: string, context: RequestContext): Promise<ChangeResult> {
  return getDb().$transaction(async (tx) => {
    if (!(await projectExists(tx, projectId))) return "notFound";
    if (input.milestoneId && !(await tx.projectMilestone.findFirst({ where: { id: input.milestoneId, projectId }, select: { id: true } }))) {
      return "invalidMilestone";
    }
    if (input.assigneeId && !(await isTeamMember(tx, input.assigneeId))) return "invalidOwner";
    const task = await tx.projectTask.create({ data: { projectId, ...input }, select: { id: true } });
    await touch(tx, projectId);
    const metadata = { taskId: task.id, isInternal: input.isInternal };
    await recordAudit({ actorId, action: "project.task_added", targetType: "Project", targetId: projectId, metadata, context }, tx);
    return "saved";
  });
}

export async function updateTaskStatus(projectId: string, change: TaskStatusChange, actorId: string, context: RequestContext): Promise<ChangeResult> {
  return getDb().$transaction(async (tx) => {
    const task = await tx.projectTask.findFirst({ where: { id: change.itemId, projectId }, select: { status: true } });
    if (!task) return "notFound";
    if (task.status === change.status) return "saved";
    await tx.projectTask.update({ where: { id: change.itemId }, data: { status: change.status } });
    await touch(tx, projectId);
    const metadata = { taskId: change.itemId, from: task.status, to: change.status };
    await recordAudit({ actorId, action: "project.task_updated", targetType: "Project", targetId: projectId, metadata, context }, tx);
    return "saved";
  });
}

export async function addDeliverable(projectId: string, input: DeliverableInput, actorId: string, context: RequestContext): Promise<ChangeResult> {
  return getDb().$transaction(async (tx) => {
    if (!(await projectExists(tx, projectId))) return "notFound";
    const deliverable = await tx.deliverable.create({ data: { projectId, ...input }, select: { id: true } });
    await touch(tx, projectId);
    const metadata = { deliverableId: deliverable.id, url: input.url, visibleToCustomer: input.visibleToCustomer };
    await recordAudit({ actorId, action: "project.deliverable_added", targetType: "Project", targetId: projectId, metadata, context }, tx);
    return "saved";
  });
}

export async function removeDeliverable(projectId: string, deliverableId: string, actorId: string, context: RequestContext): Promise<ChangeResult> {
  return getDb().$transaction(async (tx) => {
    const deliverable = await tx.deliverable.findFirst({ where: { id: deliverableId, projectId }, select: { title: true, url: true } });
    if (!deliverable) return "notFound";
    await tx.deliverable.delete({ where: { id: deliverableId } });
    await touch(tx, projectId);
    const metadata = { deliverableId, title: deliverable.title, url: deliverable.url };
    await recordAudit({ actorId, action: "project.deliverable_removed", targetType: "Project", targetId: projectId, metadata, context }, tx);
    return "saved";
  });
}

export async function addProjectNote(projectId: string, body: string, actorId: string): Promise<ChangeResult> {
  return getDb().$transaction(async (tx) => {
    if (!(await projectExists(tx, projectId))) return "notFound";
    await tx.projectNote.create({ data: { projectId, body, authorId: actorId } });
    await touch(tx, projectId);
    return "saved";
  });
}
