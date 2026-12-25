import type { Metadata } from "next";
import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { Button, Select } from "@/components/ui";
import { ASSESSMENTS_PAGE_SIZE, assessmentListQuerySchema, assessmentStatuses, listAssessments } from "@/modules/assessments";
import { requireAdminPage } from "@/modules/identity";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("admin.assessments"))("title") };
}

interface PageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** Assessments list: newest first, filter by status (decision 0012). */
export default async function AssessmentsPage({ searchParams }: PageProps) {
  const actor = await requireAdminPage("assessments.read");
  const params = await searchParams;
  const query = assessmentListQuerySchema.parse({ status: first(params.status), page: first(params.page) });
  const { items, total } = await listAssessments(actor, query);
  const pageCount = Math.max(1, Math.ceil(total / ASSESSMENTS_PAGE_SIZE));

  const t = await getTranslations("admin");
  const format = await getFormatter();
  const pageHref = (target: number) => {
    const search = new URLSearchParams();
    if (query.status) search.set("status", query.status);
    search.set("page", String(target));
    return `/admin/assessments?${search.toString()}`;
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-3xl font-bold">{t("assessments.title")}</h1>
        <p className="text-navy" aria-live="polite">
          {t("assessments.count", { count: total })}
        </p>
      </div>
      <Link href="/admin/assessments/opt-outs" className="w-fit font-medium text-blue underline">
        {t("optOuts.link")}
      </Link>

      <form method="get" aria-label={t("assessments.filters.label")} className="flex flex-wrap items-end gap-4 rounded-xl bg-white p-4">
        <Select
          name="status"
          label={t("assessments.filters.status")}
          defaultValue={query.status ?? ""}
          options={[
            { value: "", label: t("assessments.filters.allStatuses") },
            ...assessmentStatuses.map((value) => ({ value, label: t(`assessmentStatuses.${value}`) })),
          ]}
        />
        <Button type="submit" variant="secondary">
          {t("assessments.filters.apply")}
        </Button>
      </form>

      {items.length === 0 ? (
        <p className="rounded-xl bg-white p-6 text-slate">{t("assessments.empty")}</p>
      ) : (
        <div className="overflow-x-auto rounded-xl bg-white">
          <table className="w-full min-w-[48rem] text-start text-sm">
            <thead className="border-b border-gray-light">
              <tr>
                {(["requested", "website", "lead", "status", "score"] as const).map((column) => (
                  <th key={column} scope="col" className="px-4 py-3 text-start font-semibold">
                    {t(`assessments.columns.${column}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id} className="border-b border-gray-light last:border-0">
                  <td className="px-4 py-3 whitespace-nowrap">{format.dateTime(item.createdAt, { dateStyle: "medium", timeStyle: "short" })}</td>
                  <td className="px-4 py-3">
                    <Link href={`/admin/assessments/${item.id}`} dir="ltr" className="font-medium text-blue underline underline-offset-4">
                      {item.website.host}
                    </Link>
                    {item.reusedFromId ? <span className="block text-slate">{t("assessments.reused")}</span> : null}
                  </td>
                  <td className="px-4 py-3">
                    {item.lead ? (
                      <Link href={`/admin/leads/${item.lead.id}`} className="text-blue underline underline-offset-4">
                        {item.lead.contacts[0]?.name ?? item.lead.businessName ?? t("lead.notGiven")}
                      </Link>
                    ) : (
                      <span className="text-slate">{item.expiresAt ? t("assessments.unclaimed") : "—"}</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {t(`assessmentStatuses.${item.status}`)}
                    {item.failureCode ? <span className="block text-slate" dir="ltr">{item.failureCode}</span> : null}
                  </td>
                  <td className="px-4 py-3 tabular-nums">
                    {item.overallScore ?? "—"}
                    {item.isPartial ? <span className="ms-2 text-slate">{t("assessments.partial")}</span> : null}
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
