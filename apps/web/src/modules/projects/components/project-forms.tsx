"use client";

import { useTranslations } from "next-intl";
import { type ReactNode, useActionState } from "react";
import { Alert, Button, Checkbox, Input, Select, Textarea } from "@/components/ui";
import {
  addDeliverableAction,
  addMilestoneAction,
  addProjectNoteAction,
  addTaskAction,
  type ProjectFormState,
  removeDeliverableAction,
  startProjectAction,
  updateMilestoneStatusAction,
  updateProjectAction,
  updateTaskStatusAction,
} from "../actions";
import { milestoneStatuses, type ProjectStatus, projectStatuses, taskStatuses } from "../constants";
import type { ErrorCode } from "../rules";

/** Admin forms of the projects module (decision 0015). Each action checks permissions again. */

type Action = (state: ProjectFormState, formData: FormData) => Promise<ProjectFormState>;
type Option = { id: string; name: string };
const idle: ProjectFormState = { status: "idle" };

function useProjectForm(action: Action) {
  const t = useTranslations("admin.project");
  const [state, formAction, pending] = useActionState(action, idle);
  const values: Partial<Record<string, string>> = state.status === "invalid" ? state.values : {};
  const errors: Partial<Record<string, ErrorCode>> = state.status === "invalid" ? state.errors : {};
  const error = (name: string) => {
    const code = errors[name];
    return code ? t(`errors.${code}`) : undefined;
  };
  const value = (name: string, fallback: string) => values[name] ?? fallback;
  return { t, state, formAction, pending, error, value };
}

function Result({ state, showSaved = true }: { state: ProjectFormState; showSaved?: boolean }) {
  const t = useTranslations("admin.project.result");
  if (state.status === "idle" || (state.status === "saved" && !showSaved)) return null;
  return <Alert tone={state.status === "saved" ? "success" : "error"}>{t(state.status)}</Alert>;
}

function Frame({ action, children }: { action: (formData: FormData) => void; children: ReactNode }) {
  return (
    <form action={action} className="flex flex-col gap-3">
      {children}
    </form>
  );
}

const teamOptions = (team: readonly Option[], nobody: string) => [{ value: "", label: nobody }, ...team.map((member) => ({ value: member.id, label: member.name }))];

export function StartProjectForm({
  organizationId,
  leadId,
  proposals,
  team,
}: {
  organizationId: string;
  leadId: string;
  proposals: readonly { id: string; title: string }[];
  team: readonly Option[];
}) {
  const { t, state, formAction, pending, error, value } = useProjectForm(startProjectAction);
  return (
    <Frame action={formAction}>
      <input type="hidden" name="organizationId" value={organizationId} />
      <input type="hidden" name="leadId" value={leadId} />
      <Input name="name" label={t("fields.name")} defaultValue={value("name", "")} maxLength={160} required error={error("name")} />
      <Select
        name="proposalId"
        label={t("fields.proposal")}
        defaultValue={value("proposalId", proposals[0]?.id ?? "")}
        options={[{ value: "", label: t("fields.proposalNone") }, ...proposals.map((proposal) => ({ value: proposal.id, label: proposal.title }))]}
        error={error("proposalId")}
      />
      <Select name="ownerId" label={t("fields.owner")} defaultValue={value("ownerId", "")} options={teamOptions(team, t("nobody"))} error={error("ownerId")} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Input name="startDate" type="date" label={t("fields.startDate")} defaultValue={value("startDate", "")} error={error("startDate")} />
        <Input name="targetDate" type="date" label={t("fields.targetDate")} defaultValue={value("targetDate", "")} error={error("targetDate")} />
      </div>
      <Button type="submit" className="w-fit" disabled={pending}>
        {t("create")}
      </Button>
      <Result state={state} />
    </Frame>
  );
}

export interface ProjectDetails {
  id: string;
  name: string;
  status: ProjectStatus;
  ownerId: string | null;
  startDate: string;
  targetDate: string;
}

export function ProjectDetailsForm({ project, team }: { project: ProjectDetails; team: readonly Option[] }) {
  const { t, state, formAction, pending, error, value } = useProjectForm(updateProjectAction);
  const admin = useTranslations("admin");
  return (
    <Frame action={formAction}>
      <input type="hidden" name="projectId" value={project.id} />
      <Input name="name" label={t("fields.name")} defaultValue={value("name", project.name)} maxLength={160} required error={error("name")} />
      <Select
        name="status"
        label={t("fields.status")}
        defaultValue={value("status", project.status)}
        options={projectStatuses.map((status) => ({ value: status, label: admin(`projectStatuses.${status}`) }))}
      />
      <Select name="ownerId" label={t("fields.owner")} defaultValue={value("ownerId", project.ownerId ?? "")} options={teamOptions(team, t("nobody"))} error={error("ownerId")} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Input name="startDate" type="date" label={t("fields.startDate")} defaultValue={value("startDate", project.startDate)} error={error("startDate")} />
        <Input name="targetDate" type="date" label={t("fields.targetDate")} defaultValue={value("targetDate", project.targetDate)} error={error("targetDate")} />
      </div>
      <Button type="submit" className="w-fit" disabled={pending}>
        {t("save")}
      </Button>
      <Result state={state} />
    </Frame>
  );
}

export function AddMilestoneForm({ projectId }: { projectId: string }) {
  const { t, state, formAction, pending, error, value } = useProjectForm(addMilestoneAction);
  return (
    <Frame action={formAction}>
      <input type="hidden" name="projectId" value={projectId} />
      <div className="grid gap-3 sm:grid-cols-[2fr_1fr]">
        <Input name="title" label={t("milestoneTitle")} defaultValue={value("title", "")} maxLength={200} required error={error("title")} />
        <Input name="dueDate" type="date" label={t("dueDate")} defaultValue={value("dueDate", "")} error={error("dueDate")} />
      </div>
      <Button type="submit" variant="secondary" className="w-fit" disabled={pending}>
        {t("addMilestone")}
      </Button>
      <Result state={state} showSaved={false} />
    </Frame>
  );
}

/** A compact status change for one milestone or task: a labelled select and a button. */
function ItemStatusForm({
  action,
  projectId,
  itemId,
  label,
  status,
  options,
}: {
  action: Action;
  projectId: string;
  itemId: string;
  label: string;
  status: string;
  options: readonly { value: string; label: string }[];
}) {
  const { t, state, formAction, pending } = useProjectForm(action);
  return (
    <form action={formAction} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="projectId" value={projectId} />
      <input type="hidden" name="itemId" value={itemId} />
      <select
        // Remounts when the saved status changes, so the form reset after the action shows it.
        key={status}
        name="status"
        aria-label={label}
        defaultValue={status}
        className="min-h-11 rounded-lg border border-slate bg-white px-3 text-base text-navy"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <Button type="submit" variant="secondary" disabled={pending}>
        {t("updateStatus")}
      </Button>
      {state.status !== "idle" && state.status !== "saved" ? <span className="text-sm font-medium text-error">{t(`result.${state.status}`)}</span> : null}
    </form>
  );
}

export function MilestoneStatusForm({ projectId, milestoneId, title, status }: { projectId: string; milestoneId: string; title: string; status: string }) {
  const t = useTranslations("admin");
  return (
    <ItemStatusForm
      action={updateMilestoneStatusAction}
      projectId={projectId}
      itemId={milestoneId}
      label={t("project.statusOf", { title })}
      status={status}
      options={milestoneStatuses.map((value) => ({ value, label: t(`milestoneStatuses.${value}`) }))}
    />
  );
}

export function TaskStatusForm({ projectId, taskId, title, status }: { projectId: string; taskId: string; title: string; status: string }) {
  const t = useTranslations("admin");
  return (
    <ItemStatusForm
      action={updateTaskStatusAction}
      projectId={projectId}
      itemId={taskId}
      label={t("project.statusOf", { title })}
      status={status}
      options={taskStatuses.map((value) => ({ value, label: t(`taskStatuses.${value}`) }))}
    />
  );
}

export function AddTaskForm({ projectId, milestones, team }: { projectId: string; milestones: readonly { id: string; title: string }[]; team: readonly Option[] }) {
  const { t, state, formAction, pending, error, value } = useProjectForm(addTaskAction);
  // Internal stays ticked unless the person unticks it (decision 0015).
  const internal = state.status === "invalid" ? state.values.isInternal === "on" : true;
  return (
    <Frame action={formAction}>
      <input type="hidden" name="projectId" value={projectId} />
      <Input name="title" label={t("taskTitle")} defaultValue={value("title", "")} maxLength={200} required error={error("title")} />
      <div className="grid gap-3 sm:grid-cols-3">
        <Select
          name="milestoneId"
          label={t("milestone")}
          defaultValue={value("milestoneId", "")}
          options={[{ value: "", label: t("noMilestone") }, ...milestones.map((milestone) => ({ value: milestone.id, label: milestone.title }))]}
          error={error("milestoneId")}
        />
        <Select name="assigneeId" label={t("assignee")} defaultValue={value("assigneeId", "")} options={teamOptions(team, t("nobody"))} error={error("assigneeId")} />
        <Input name="dueDate" type="date" label={t("dueDate")} defaultValue={value("dueDate", "")} error={error("dueDate")} />
      </div>
      <Checkbox name="isInternal" label={t("internal")} defaultChecked={internal} />
      <Button type="submit" variant="secondary" className="w-fit" disabled={pending}>
        {t("addTask")}
      </Button>
      <Result state={state} showSaved={false} />
    </Frame>
  );
}

export function AddDeliverableForm({ projectId }: { projectId: string }) {
  const { t, state, formAction, pending, error, value } = useProjectForm(addDeliverableAction);
  const visible = state.status === "invalid" && state.values.visibleToCustomer === "on";
  return (
    <Frame action={formAction}>
      <input type="hidden" name="projectId" value={projectId} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Input name="title" label={t("deliverableTitle")} defaultValue={value("title", "")} maxLength={200} required error={error("title")} />
        <Input
          name="url"
          type="url"
          dir="ltr"
          label={t("url")}
          hint={t("urlHint")}
          defaultValue={value("url", "")}
          maxLength={2000}
          required
          error={error("url")}
        />
      </div>
      <Checkbox name="visibleToCustomer" label={t("visible")} defaultChecked={visible} />
      <Button type="submit" variant="secondary" className="w-fit" disabled={pending}>
        {t("addDeliverable")}
      </Button>
      <Result state={state} showSaved={false} />
    </Frame>
  );
}

export function RemoveDeliverableForm({ projectId, deliverableId, title }: { projectId: string; deliverableId: string; title: string }) {
  const { t, state, formAction, pending } = useProjectForm(removeDeliverableAction);
  return (
    <form action={formAction} className="flex items-center gap-2">
      <input type="hidden" name="projectId" value={projectId} />
      <input type="hidden" name="itemId" value={deliverableId} />
      <Button type="submit" variant="secondary" disabled={pending} aria-label={t("removeNamed", { title })}>
        {t("remove")}
      </Button>
      {state.status !== "idle" && state.status !== "saved" ? <span className="text-sm font-medium text-error">{t(`result.${state.status}`)}</span> : null}
    </form>
  );
}

export function ProjectNoteForm({ projectId }: { projectId: string }) {
  const { t, state, formAction, pending, error } = useProjectForm(addProjectNoteAction);
  return (
    <Frame action={formAction}>
      <input type="hidden" name="projectId" value={projectId} />
      <Textarea name="body" label={t("note")} rows={4} required maxLength={5000} error={error("body")} />
      <Button type="submit" variant="secondary" className="w-fit" disabled={pending}>
        {t("addNote")}
      </Button>
      <Result state={state} showSaved={false} />
    </Frame>
  );
}
