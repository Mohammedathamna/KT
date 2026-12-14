import { z } from "zod";
import { logger } from "@/lib/logger";
import type { RequestContext } from "@/lib/request-context";
import { type AdminActor, assertPermission } from "@/modules/identity";
import { PROJECTS_PAGE_SIZE } from "./constants";
import {
  addDeliverable,
  addMilestone,
  addProjectNote,
  addTask,
  type ChangeResult,
  countActiveProjects,
  createProject,
  findAcceptedProposals,
  findActiveProjects,
  findOrganizationProjects,
  findProjectById,
  findProjects,
  removeDeliverable,
  updateMilestoneStatus,
  updateProject,
  updateTaskStatus,
} from "./repository";
import {
  type FieldErrors,
  milestoneStatusSchema,
  type ProjectListQuery,
  readDeliverableForm,
  readMilestoneForm,
  readNoteForm,
  readProjectForm,
  readProposalChoice,
  readTaskForm,
  taskStatusSchema,
} from "./rules";

/** Projects in the admin (decision 0015). Every function checks the permission first. */

const log = logger.child({ component: "projects" });
const uuid = z.uuid();
type Values = Record<string, unknown>;

export async function listProjects(actor: AdminActor, query: ProjectListQuery) {
  assertPermission(actor, "projects.read");
  const { total, projects } = await findProjects(query);
  return { total, projects, page: query.page, pageCount: Math.max(1, Math.ceil(total / PROJECTS_PAGE_SIZE)) };
}

export async function getProject(actor: AdminActor, projectId: string) {
  assertPermission(actor, "projects.read");
  const id = uuid.safeParse(projectId);
  return id.success ? findProjectById(id.data) : null;
}

/** Active projects for the overview: the first few and the total. */
export async function getActiveProjects(actor: AdminActor, take = 10) {
  assertPermission(actor, "projects.read");
  const [projects, total] = await Promise.all([findActiveProjects(take), countActiveProjects()]);
  return { projects, total };
}

/** A customer's projects and the accepted proposals a new one can be based on (lead page). */
export async function getOrganizationProjects(actor: AdminActor, organizationId: string) {
  assertPermission(actor, "projects.read");
  const [projects, proposals] = await Promise.all([findOrganizationProjects(organizationId), findAcceptedProposals(organizationId)]);
  return { projects, proposals };
}

export type ProjectSaveResult =
  | { status: "saved"; id: string }
  | { status: "invalid"; errors: FieldErrors }
  | { status: "notFound" };

export async function startProject(actor: AdminActor, values: Values, context: RequestContext): Promise<ProjectSaveResult> {
  assertPermission(actor, "projects.write");
  const organizationId = uuid.safeParse(values.organizationId);
  if (!organizationId.success) return { status: "notFound" };
  const form = readProjectForm(values);
  if (!form.ok) return { status: "invalid", errors: form.errors };
  const result = await createProject(organizationId.data, readProposalChoice(values), form.data, actor.userId, context);
  if (result.status === "created") {
    log.info({ projectId: result.id }, "project created");
    return { status: "saved", id: result.id };
  }
  if (result.status === "invalidProposal") return { status: "invalid", errors: { proposalId: "required" } };
  if (result.status === "invalidOwner") return { status: "invalid", errors: { ownerId: "required" } };
  return { status: "notFound" };
}

/** The project change forms: which reader and which repository function each uses. */
export const projectChanges = {
  details: async (projectId: string, values: Values, actorId: string, context: RequestContext) => {
    const form = readProjectForm(values);
    return form.ok ? updateProject(projectId, form.data, actorId, context) : form.errors;
  },
  milestone: async (projectId: string, values: Values, actorId: string, context: RequestContext) => {
    const form = readMilestoneForm(values);
    return form.ok ? addMilestone(projectId, form.data, actorId, context) : form.errors;
  },
  milestoneStatus: async (projectId: string, values: Values, actorId: string, context: RequestContext) => {
    const parsed = milestoneStatusSchema.safeParse(values);
    return parsed.success ? updateMilestoneStatus(projectId, parsed.data, actorId, context) : "notFound";
  },
  task: async (projectId: string, values: Values, actorId: string, context: RequestContext) => {
    const form = readTaskForm(values);
    return form.ok ? addTask(projectId, form.data, actorId, context) : form.errors;
  },
  taskStatus: async (projectId: string, values: Values, actorId: string, context: RequestContext) => {
    const parsed = taskStatusSchema.safeParse(values);
    return parsed.success ? updateTaskStatus(projectId, parsed.data, actorId, context) : "notFound";
  },
  deliverable: async (projectId: string, values: Values, actorId: string, context: RequestContext) => {
    const form = readDeliverableForm(values);
    return form.ok ? addDeliverable(projectId, form.data, actorId, context) : form.errors;
  },
  removeDeliverable: async (projectId: string, values: Values, actorId: string, context: RequestContext) => {
    const id = uuid.safeParse(values.itemId);
    return id.success ? removeDeliverable(projectId, id.data, actorId, context) : "notFound";
  },
  note: async (projectId: string, values: Values, actorId: string) => {
    const form = readNoteForm(values);
    return form.ok ? addProjectNote(projectId, form.data.body, actorId) : form.errors;
  },
} satisfies Record<string, (projectId: string, values: Values, actorId: string, context: RequestContext) => Promise<ChangeResult | FieldErrors>>;

export type ProjectChange = keyof typeof projectChanges;
export type ProjectChangeResult = { status: "saved" } | { status: "invalid"; errors: FieldErrors } | { status: "notFound" };

export async function changeProject(actor: AdminActor, change: ProjectChange, values: Values, context: RequestContext): Promise<ProjectChangeResult> {
  assertPermission(actor, "projects.write");
  const projectId = uuid.safeParse(values.projectId);
  if (!projectId.success) return { status: "notFound" };
  const result = await projectChanges[change](projectId.data, values, actor.userId, context);
  if (typeof result === "object") return { status: "invalid", errors: result };
  if (result === "invalidOwner") return { status: "invalid", errors: { assigneeId: "required", ownerId: "required" } };
  if (result === "invalidMilestone") return { status: "invalid", errors: { milestoneId: "required" } };
  return { status: result };
}
