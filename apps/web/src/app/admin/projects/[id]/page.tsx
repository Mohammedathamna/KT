import type { Metadata } from "next";
import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Detail, Panel } from "@/components/admin/panel";
import { ArrowBackIcon, LocalTime } from "@/components/ui";
import { hasPermission, listTeamMembers, requireAdminPage } from "@/modules/identity";
import {
  AddDeliverableForm,
  AddMilestoneForm,
  AddTaskForm,
  getProject,
  MilestoneStatusForm,
  ProjectDetailsForm,
  ProjectNoteForm,
  RemoveDeliverableForm,
  TaskStatusForm,
} from "@/modules/projects";

interface PageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("admin.projects"))("title") };
}

const linkClasses = "font-medium text-blue underline underline-offset-4";
const badgeClasses = "rounded bg-gray-light px-2 py-0.5 text-xs font-semibold text-navy";

/** One project (decision 0015): details, milestones, tasks, link deliverables and internal notes. */
export default async function ProjectPage({ params }: PageProps) {
  const actor = await requireAdminPage("projects.read");
  const project = await getProject(actor, (await params).id);
  if (!project) notFound();

  const canWrite = hasPermission(actor, "projects.write");
  const team = canWrite ? await listTeamMembers(actor) : [];
  const t = await getTranslations("admin");
  const format = await getFormatter();
  const day = (value: Date) => format.dateTime(value, { dateStyle: "medium", timeZone: "UTC" });
  const localDay = (value: Date | null) => (value ? <LocalTime iso={value.toISOString()} dateOnly /> : null);
  const leadId = project.organization.convertedFromLeadId;

  return (
    <div className="flex flex-col gap-6">
      <Link href="/admin/projects" className="inline-flex min-h-11 w-fit items-center gap-2 font-medium text-blue underline-offset-4 hover:underline">
        <ArrowBackIcon />
        {t("project.back")}
      </Link>
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h1 className="text-3xl font-bold">{project.name}</h1>
        <p className="font-medium">{t(`projectStatuses.${project.status}`)}</p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
        <div className="flex flex-col gap-6">
          <Panel title={t("project.detailsTitle")}>
            <dl className="flex flex-col gap-2 text-sm">
              <Detail label={t("project.customer")}>
                {project.organization.name}
                {leadId && hasPermission(actor, "crm.read") ? (
                  <Link href={`/admin/leads/${leadId}`} className={`${linkClasses} ms-3`}>
                    {t("project.fromLead")}
                  </Link>
                ) : null}
              </Detail>
              <Detail label={t("project.proposal")}>
                {project.proposal ? (
                  hasPermission(actor, "crm.read") ? (
                    <Link href={`/admin/proposals/${project.proposal.id}`} className={linkClasses}>
                      {project.proposal.title}
                    </Link>
                  ) : (
                    project.proposal.title
                  )
                ) : (
                  "—"
                )}
              </Detail>
              <Detail label={t("project.owner")}>{project.owner?.name ?? t("project.nobody")}</Detail>
              <Detail label={t("project.fields.startDate")}>{project.startDate ? day(project.startDate) : "—"}</Detail>
              <Detail label={t("project.fields.targetDate")}>{project.targetDate ? day(project.targetDate) : "—"}</Detail>
              {project.completedAt ? <Detail label={t("projectStatuses.COMPLETED")}>{t.rich("project.completedOn", { date: () => localDay(project.completedAt) })}</Detail> : null}
            </dl>
          </Panel>

          <Panel title={t("project.milestonesTitle")}>
            {project.milestones.length === 0 ? <p className="text-sm text-slate">{t("project.noMilestones")}</p> : null}
            {project.milestones.length > 0 ? (
              <ol className="flex flex-col gap-3 text-sm">
                {project.milestones.map((milestone) => (
                  <li key={milestone.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-light pb-3 last:border-0">
                    <span>
                      <span className="font-medium">{milestone.title}</span>
                      {milestone.dueDate ? <span className="ms-2 text-slate">{t("project.due", { date: day(milestone.dueDate) })}</span> : null}
                    </span>
                    {canWrite ? (
                      <MilestoneStatusForm projectId={project.id} milestoneId={milestone.id} title={milestone.title} status={milestone.status} />
                    ) : (
                      <span>{t(`milestoneStatuses.${milestone.status}`)}</span>
                    )}
                  </li>
                ))}
              </ol>
            ) : null}
            {canWrite ? <AddMilestoneForm projectId={project.id} /> : null}
          </Panel>

          <Panel title={t("project.tasksTitle")}>
            {project.tasks.length === 0 ? <p className="text-sm text-slate">{t("project.noTasks")}</p> : null}
            {project.tasks.length > 0 ? (
              <ul className="flex flex-col gap-3 text-sm">
                {project.tasks.map((task) => (
                  <li key={task.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-light pb-3 last:border-0">
                    <span className="flex flex-col gap-1">
                      <span className={task.status === "DONE" ? "font-medium text-slate line-through" : "font-medium"}>{task.title}</span>
                      <span className="flex flex-wrap gap-x-3 text-slate">
                        {task.milestone ? <span>{task.milestone.title}</span> : null}
                        {task.assignee ? <span>{task.assignee.name}</span> : null}
                        {task.dueDate ? <span>{t("project.due", { date: day(task.dueDate) })}</span> : null}
                        {task.isInternal ? <span className={badgeClasses}>{t("project.internalBadge")}</span> : null}
                      </span>
                    </span>
                    {canWrite ? (
                      <TaskStatusForm projectId={project.id} taskId={task.id} title={task.title} status={task.status} />
                    ) : (
                      <span>{t(`taskStatuses.${task.status}`)}</span>
                    )}
                  </li>
                ))}
              </ul>
            ) : null}
            {canWrite ? (
              <AddTaskForm
                projectId={project.id}
                milestones={project.milestones.map((milestone) => ({ id: milestone.id, title: milestone.title }))}
                team={team}
              />
            ) : null}
          </Panel>

          <Panel title={t("project.deliverablesTitle")}>
            {project.deliverables.length === 0 ? <p className="text-sm text-slate">{t("project.noDeliverables")}</p> : null}
            {project.deliverables.length > 0 ? (
              <ul className="flex flex-col gap-3 text-sm">
                {project.deliverables.map((deliverable) => (
                  <li key={deliverable.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-light pb-3 last:border-0">
                    <span className="flex flex-col gap-1">
                      <a href={deliverable.url} target="_blank" rel="noopener noreferrer" className={linkClasses}>
                        {deliverable.title}
                        <span className="sr-only"> {t("project.opensInNewTab")}</span>
                      </a>
                      <span className="flex flex-wrap gap-x-3 text-slate">
                        <span dir="ltr" className="break-all">
                          {new URL(deliverable.url).host}
                        </span>
                        {deliverable.visibleToCustomer ? <span className={badgeClasses}>{t("project.visibleBadge")}</span> : null}
                      </span>
                    </span>
                    {canWrite ? <RemoveDeliverableForm projectId={project.id} deliverableId={deliverable.id} title={deliverable.title} /> : null}
                  </li>
                ))}
              </ul>
            ) : null}
            {canWrite ? <AddDeliverableForm projectId={project.id} /> : null}
          </Panel>
        </div>

        <div className="flex flex-col gap-6">
          {canWrite ? (
            <Panel title={t("project.editTitle")}>
              <ProjectDetailsForm
                project={{
                  id: project.id,
                  name: project.name,
                  status: project.status,
                  ownerId: project.ownerId,
                  startDate: project.startDate?.toISOString().slice(0, 10) ?? "",
                  targetDate: project.targetDate?.toISOString().slice(0, 10) ?? "",
                }}
                team={team}
              />
            </Panel>
          ) : null}
          <Panel title={t("project.notesTitle")}>
            <p className="text-sm text-slate">{t("project.notesHint")}</p>
            {canWrite ? <ProjectNoteForm projectId={project.id} /> : null}
            {project.notes.length === 0 ? <p className="text-sm text-slate">{t("project.noNotes")}</p> : null}
            <ol className="flex flex-col gap-4 text-sm">
              {project.notes.map((note) => (
                <li key={note.id} className="border-s-2 border-gray-light ps-4">
                  <p className="text-slate">
                    {t.rich("project.by", {
                      date: () => <LocalTime iso={note.createdAt.toISOString()} />,
                      name: note.author?.name ?? "—",
                    })}
                  </p>
                  <p className="mt-1 whitespace-pre-line">{note.body}</p>
                </li>
              ))}
            </ol>
          </Panel>
        </div>
      </div>
    </div>
  );
}
