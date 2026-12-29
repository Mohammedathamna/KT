import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Button, LocalTime, Select } from "@/components/ui";
import { requireAdminPage } from "@/modules/identity";
import { listReports, REPORTS_PAGE_SIZE, reportListQuerySchema, workState } from "@/modules/reports";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("admin.reports"))("title") };
}

interface PageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

const statuses = ["DRAFT", "GENERATING", "APPROVED", "SENT", "FAILED"] as const;

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** Reports list, newest first: drafts wait here for the team's review (decision 0013). */
export default async function ReportsPage({ searchParams }: PageProps) {
  const actor = await requireAdminPage("reports.read");
  const params = await searchParams;
  const query = reportListQuerySchema.parse({ status: first(params.status), page: first(params.page) });
  const { items, total } = await listReports(actor, query);
  const pageCount = Math.max(1, Math.ceil(total / REPORTS_PAGE_SIZE));
  const t = await getTranslations("admin");
  const now = new Date();
  const pageHref = (target: number) => `/admin/reports?${new URLSearchParams({ ...(query.status ? { status: query.status } : {}), page: String(target) })}`;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-3xl font-bold">{t("reports.title")}</h1>
        <p className="text-navy" aria-live="polite">
          {t("reports.count", { count: total })}
        </p>
      </div>

      <form method="get" aria-label={t("reports.filters.label")} className="flex flex-wrap items-end gap-4 rounded-xl bg-white p-4">
        <Select
          name="status"
          label={t("reports.filters.status")}
          defaultValue={query.status ?? ""}
          options={[{ value: "", label: t("reports.filters.allStatuses") }, ...statuses.map((value) => ({ value, label: t(`reportStatuses.${value}`) }))]}
        />
        <Button type="submit" variant="secondary">
          {t("reports.filters.apply")}
        </Button>
      </form>

      {items.length === 0 ? (
        <p className="rounded-xl bg-white p-6 text-slate">{t("reports.empty")}</p>
      ) : (
        <div className="overflow-x-auto rounded-xl bg-white">
          <table className="w-full min-w-[44rem] text-start text-sm">
            <thead className="border-b border-gray-light">
              <tr>
                {(["created", "website", "language", "status", "writer"] as const).map((column) => (
                  <th key={column} scope="col" className="px-4 py-3 text-start font-semibold">
                    {t(`reports.columns.${column}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id} className="border-b border-gray-light last:border-0">
                  <td className="px-4 py-3 whitespace-nowrap"><LocalTime iso={item.createdAt.toISOString()} /></td>
                  <td className="px-4 py-3">
                    <Link href={`/admin/reports/${item.id}`} dir="ltr" className="font-medium text-blue underline underline-offset-4">
                      {item.assessment.website.host}
                    </Link>
                  </td>
                  <td className="px-4 py-3">{t(`lead.languages.${item.locale}`)}</td>
                  <td className="px-4 py-3">
                    {t(`reportStatuses.${item.status}`)}
                    {["waiting", "stopped"].includes(workState(item, now)) ? <span className="ms-2 font-semibold">({t("report.needsAttention")})</span> : null}
                  </td>
                  <td className="px-4 py-3" dir="ltr">
                    {item.model === "template" ? t("report.template") : (item.model ?? "—")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {pageCount > 1 ? (
        <nav aria-label={t("leads.pagination.label")} className="flex items-center justify-between gap-4">
          {query.page > 1 ? (
            <Link href={pageHref(query.page - 1)} className="min-h-11 content-center font-medium text-blue underline underline-offset-4">
              {t("leads.pagination.previous")}
            </Link>
          ) : (
            <span />
          )}
          <span>{t("leads.pagination.page", { page: query.page, pageCount })}</span>
          {query.page < pageCount ? (
            <Link href={pageHref(query.page + 1)} className="min-h-11 content-center font-medium text-blue underline underline-offset-4">
              {t("leads.pagination.next")}
            </Link>
          ) : (
            <span />
          )}
        </nav>
      ) : null}
    </div>
  );
}
