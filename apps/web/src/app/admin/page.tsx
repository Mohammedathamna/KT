import type { Metadata } from "next";
import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { Panel } from "@/components/admin/panel";
import { getRecentAssessmentCounts } from "@/modules/assessments";
import { getLeadCountsByStatus, leadStatuses } from "@/modules/crm";
import { hasPermission, requireAdminPage } from "@/modules/identity";
import { getActiveProjects } from "@/modules/projects";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin");
  // The layout's title template does not apply to a page in the layout's own segment.
  return { title: { absolute: `${t("overview.title")} | ${t("meta.title")} | Keep Track` } };
}

const linkClasses = "font-medium text-blue underline underline-offset-4";

/** Admin home (decision 0015): leads by status, recent assessments and active projects, each shown only with its read permission. */
export default async function AdminOverviewPage() {
  const actor = await requireAdminPage();
  const [leadCounts, assessmentCounts, active] = await Promise.all([
    hasPermission(actor, "crm.read") ? getLeadCountsByStatus(actor) : null,
    hasPermission(actor, "assessments.read") ? getRecentAssessmentCounts(actor) : null,
    hasPermission(actor, "projects.read") ? getActiveProjects(actor) : null,
  ]);
  const t = await getTranslations("admin");
  const format = await getFormatter();

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-3xl font-bold">{t("overview.title")}</h1>
      <div className="grid gap-6 lg:grid-cols-2">
        {leadCounts ? (
          <Panel title={t("overview.leadsTitle")}>
            <p>{t("overview.leadsTotal", { count: Object.values(leadCounts).reduce((sum, count) => sum + count, 0) })}</p>
            <ul className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
              {leadStatuses.map((status) => (
                <li key={status} className="flex justify-between gap-2 border-b border-gray-light py-1">
                  <Link href={`/admin/leads?status=${status}`} className={linkClasses}>
                    {t(`statuses.${status}`)}
                  </Link>
                  <span className="font-semibold tabular-nums">{leadCounts[status] ?? 0}</span>
                </li>
              ))}
            </ul>
            <Link href="/admin/leads" className={`${linkClasses} w-fit`}>
              {t("overview.allLeads")}
            </Link>
          </Panel>
        ) : null}

        {assessmentCounts ? (
          <Panel title={t("overview.assessmentsTitle")}>
            <p>{t("overview.assessmentsTotal", { count: assessmentCounts.reduce((sum, row) => sum + row.count, 0) })}</p>
            {assessmentCounts.length > 0 ? (
              <ul className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
                {assessmentCounts.map((row) => (
                  <li key={row.status} className="flex justify-between gap-2 border-b border-gray-light py-1">
                    <span>{t(`assessmentStatuses.${row.status}`)}</span>
                    <span className="font-semibold tabular-nums">{row.count}</span>
                  </li>
                ))}
              </ul>
            ) : null}
            <Link href="/admin/assessments" className={`${linkClasses} w-fit`}>
              {t("overview.allAssessments")}
            </Link>
          </Panel>
        ) : null}

        {active ? (
          <Panel title={t("overview.projectsTitle")} className="lg:col-span-2">
            <p>{t("overview.projectsTotal", { count: active.total })}</p>
            {active.projects.length > 0 ? (
              <ul className="flex flex-col gap-2 text-sm">
                {active.projects.map((project) => (
                  <li key={project.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-gray-light py-2 last:border-0">
                    <span>
                      <Link href={`/admin/projects/${project.id}`} className={linkClasses}>
                        {project.name}
                      </Link>
                      <span className="ms-2 text-slate">{project.organization.name}</span>
                    </span>
                    <span className="flex flex-wrap gap-x-4 text-slate">
                      <span className="text-navy">{t(`projectStatuses.${project.status}`)}</span>
                      <span>{t("overview.openTasks", { count: project._count.tasks })}</span>
                      <span>
                        {project.targetDate
                          ? t("overview.target", { date: format.dateTime(project.targetDate, { dateStyle: "medium", timeZone: "UTC" }) })
                          : t("overview.noTarget")}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            ) : null}
            <Link href="/admin/projects" className={`${linkClasses} w-fit`}>
              {t("overview.allProjects")}
            </Link>
          </Panel>
        ) : null}
      </div>
    </div>
  );
}
