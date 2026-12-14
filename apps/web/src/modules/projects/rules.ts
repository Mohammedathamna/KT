import { z } from "zod";
import { type MilestoneStatus, milestoneStatuses, type ProjectStatus, projectStatuses, type TaskStatus, taskStatuses } from "./constants";

/**
 * Project rules (decision 0015). Pure functions, tested in rules.test.ts: form values in,
 * validated data or field errors out.
 */

type Values = Record<string, unknown>;
export type ErrorCode = "required" | "tooLong" | "date" | "dateOrder" | "url";
export type FieldErrors = Record<string, ErrorCode>;
export type FormResult<T> = { ok: true; data: T } | { ok: false; errors: FieldErrors };

const str = (values: Values, name: string) => {
  const value = values[name];
  return typeof value === "string" ? value.replace(/\r\n/g, "\n").trim() : "";
};

const uuid = z.uuid();
const limits = { name: 160, title: 200, url: 2000, note: 5000 } as const;

function requiredText(values: Values, name: string, max: number, errors: FieldErrors): string {
  const value = str(values, name);
  if (!value) errors[name] = "required";
  else if (value.length > max) errors[name] = "tooLong";
  return value;
}

/** An optional calendar date (YYYY-MM-DD) as midnight UTC. */
function optionalDate(values: Values, name: string, errors: FieldErrors): Date | null {
  const value = str(values, name);
  if (!value) return null;
  const parsed = z.iso.date().safeParse(value);
  if (!parsed.success) {
    errors[name] = "date";
    return null;
  }
  return new Date(`${parsed.data}T00:00:00.000Z`);
}

/** An optional id from a select; anything that is not a UUID counts as not chosen. */
function optionalId(values: Values, name: string): string | null {
  const parsed = uuid.safeParse(str(values, name));
  return parsed.success ? parsed.data : null;
}

const checked = (values: Values, name: string) => values[name] === "on";

function result<T>(errors: FieldErrors, data: T): FormResult<T> {
  return Object.keys(errors).length > 0 ? { ok: false, errors } : { ok: true, data };
}

export interface ProjectInput {
  name: string;
  status: ProjectStatus;
  ownerId: string | null;
  startDate: Date | null;
  targetDate: Date | null;
}

/** Reads the project form. A new project starts as PLANNED when no status is sent. */
export function readProjectForm(values: Values): FormResult<ProjectInput> {
  const errors: FieldErrors = {};
  const name = requiredText(values, "name", limits.name, errors);
  const statusText = str(values, "status");
  const status = z.enum(projectStatuses).safeParse(statusText || "PLANNED");
  if (!status.success) errors.status = "required";
  const startDate = optionalDate(values, "startDate", errors);
  const targetDate = optionalDate(values, "targetDate", errors);
  if (startDate && targetDate && targetDate < startDate) errors.targetDate = "dateOrder";
  return result(errors, {
    name,
    status: status.success ? status.data : "PLANNED",
    ownerId: optionalId(values, "ownerId"),
    startDate,
    targetDate,
  });
}

/** The proposal a new project is based on, if one was chosen. */
export function readProposalChoice(values: Values): string | null {
  return optionalId(values, "proposalId");
}

/** Completion time: kept while the project stays completed, set when it becomes completed, cleared otherwise. */
export function completedAtFor(status: ProjectStatus, previous: Date | null, now: Date): Date | null {
  return status === "COMPLETED" ? (previous ?? now) : null;
}

/** Projects the team is still working on (overview). */
export function isActiveProject(status: ProjectStatus): boolean {
  return status !== "COMPLETED" && status !== "CANCELLED";
}

export const activeProjectStatuses = projectStatuses.filter(isActiveProject);

export interface MilestoneInput {
  title: string;
  dueDate: Date | null;
}

export function readMilestoneForm(values: Values): FormResult<MilestoneInput> {
  const errors: FieldErrors = {};
  const title = requiredText(values, "title", limits.title, errors);
  return result(errors, { title, dueDate: optionalDate(values, "dueDate", errors) });
}

export interface TaskInput {
  title: string;
  milestoneId: string | null;
  assigneeId: string | null;
  dueDate: Date | null;
  isInternal: boolean;
}

export function readTaskForm(values: Values): FormResult<TaskInput> {
  const errors: FieldErrors = {};
  const title = requiredText(values, "title", limits.title, errors);
  return result(errors, {
    title,
    milestoneId: optionalId(values, "milestoneId"),
    assigneeId: optionalId(values, "assigneeId"),
    dueDate: optionalDate(values, "dueDate", errors),
    isInternal: checked(values, "isInternal"),
  });
}

/** Only https links without a user name or password (they would put credentials in the database). */
export function isAllowedDeliverableUrl(value: string): boolean {
  if (value.length > limits.url) return false;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  return url.protocol === "https:" && !url.username && !url.password && url.hostname.length > 0;
}

export interface DeliverableInput {
  title: string;
  url: string;
  visibleToCustomer: boolean;
}

export function readDeliverableForm(values: Values): FormResult<DeliverableInput> {
  const errors: FieldErrors = {};
  const title = requiredText(values, "title", limits.title, errors);
  const url = str(values, "url");
  if (!url) errors.url = "required";
  else if (!isAllowedDeliverableUrl(url)) errors.url = "url";
  return result(errors, { title, url, visibleToCustomer: checked(values, "visibleToCustomer") });
}

export function readNoteForm(values: Values): FormResult<{ body: string }> {
  const errors: FieldErrors = {};
  const body = requiredText(values, "body", limits.note, errors);
  return result(errors, { body });
}

export const milestoneStatusSchema = z.object({ itemId: uuid, status: z.enum(milestoneStatuses) });
export const taskStatusSchema = z.object({ itemId: uuid, status: z.enum(taskStatuses) });
export type MilestoneStatusChange = { itemId: string; status: MilestoneStatus };
export type TaskStatusChange = { itemId: string; status: TaskStatus };

export const projectListQuerySchema = z.object({
  status: z.enum(projectStatuses).optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(10_000).catch(1),
});
export type ProjectListQuery = z.infer<typeof projectListQuerySchema>;
