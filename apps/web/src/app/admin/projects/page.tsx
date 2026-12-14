import type { Metadata } from "next";
import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { Button, Select } from "@/components/ui";
import { requireAdminPage } from "@/modules/identity";
import { listProjects, projectListQuerySchema, projectStatuses } from "@/modules/projects";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("admin.projects"))("title") };
}

interface PageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** Projects list (decision 0015): most recently changed first, filter by status. */
export default async function ProjectsPage({ searchParams }: PageProps) {
  const actor = await requireAdminPage("projects.read");
  const params = await searchParams;
  const query = projectListQuerySchema.parse({ status: first(params.status), page: first(params.page) });
  const { projects, total, page, pageCount } = await listProjects(actor, query);
  const t = await getTranslations("admin");
  const format = await getFormatter();

  const pageHref = (target: number) => {
    const search = new URLSearchParams();
    if (query.status) search.set("status", query.status);
    search.set("page", String(target));
    return `/admin/projects?${search.toString()}`;
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-3xl font-bold">{t("projects.title")}</h1>
        <p className="text-navy" aria-live="polite">
          {t("projects.count", { count: total })}
        </p>
      </div>

      <form method="get" aria-label={t("projects.filters.label")} className="flex flex-wrap items-end gap-4 rounded-xl bg-white p-4">
        <Select
          name="status"
          label={t("projects.filters.status")}
          defaultValue={query.status ?? ""}
          options={[{ value: "", label: t("projects.filters.allStatuses") }, ...projectStatuses.map((value) => ({ value, label: t(`projectStatuses.${value}`) }))]}
        />
        <Button type="submit" variant="secondary">
          {t("projects.filters.apply")}
        </Button>
      </form>

      {projects.length === 0 ? (
        <p className="rounded-xl bg-white p-6 text-slate">{t("projects.empty")}</p>
      ) : (
        <div className="overflow-x-auto rounded-xl bg-white">
          <table className="w-full min-w-[48rem] text-start text-sm">
            <thead className="border-b border-gray-light">
              <tr>
                {(["name", "customer", "status", "owner", "targetDate", "openTasks"] as const).map((column) => (
                  <th key={column} scope="col" className="px-4 py-3 text-start font-semibold">
                    {t(`projects.columns.${column}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {projects.map((project) => (
                <tr key={project.id} className="border-b border-gray-light last:border-0">
                  <td className="px-4 py-3">
                    <Link href={`/admin/projects/${project.id}`} className="font-medium text-blue underline underline-offset-4">
                      {project.name}
                    </Link>
                  </td>
                  <td className="px-4 py-3">{project.organization.name}</td>
                  <td className="px-4 py-3">{t(`projectStatuses.${project.status}`)}</td>
                  <td className="px-4 py-3">{project.owner?.name ?? <span className="text-slate">{t("projects.noOwner")}</span>}</td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    {project.targetDate ? format.dateTime(project.targetDate, { dateStyle: "medium", timeZone: "UTC" }) : "—"}
                  </td>
                  <td className="px-4 py-3 tabular-nums">{project._count.tasks}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {pageCount > 1 ? (
        <nav aria-label={t("projects.pagination.label")} className="flex items-center justify-between gap-4">
          {page > 1 ? (
            <Link href={pageHref(page - 1)} className="min-h-11 content-center font-medium text-blue underline underline-offset-4">
              {t("projects.pagination.previous")}
            </Link>
          ) : (
            <span />
          )}
          <span>{t("projects.pagination.page", { page, pageCount })}</span>
          {page < pageCount ? (
            <Link href={pageHref(page + 1)} className="min-h-11 content-center font-medium text-blue underline underline-offset-4">
              {t("projects.pagination.next")}
            </Link>
          ) : (
            <span />
          )}
        </nav>
      ) : null}
    </div>
  );
}
