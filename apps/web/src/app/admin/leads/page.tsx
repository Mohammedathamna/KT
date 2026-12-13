import type { Metadata } from "next";
import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { Button, Input, Select } from "@/components/ui";
import { isFollowUpOverdue, leadListQuerySchema, leadStatuses, listLeads } from "@/modules/crm";
import { requireAdminPage } from "@/modules/identity";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("admin.leads"))("title") };
}

interface PageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** Leads list: newest first, filter by status, search by name, email or business. */
export default async function LeadsPage({ searchParams }: PageProps) {
  const actor = await requireAdminPage("crm.read");
  const params = await searchParams;
  const query = leadListQuerySchema.parse({ status: first(params.status), q: first(params.q), page: first(params.page) });
  const { leads, total, page, pageCount } = await listLeads(actor, query);

  const t = await getTranslations("admin");
  const format = await getFormatter();
  const now = new Date();

  const pageHref = (target: number) => {
    const search = new URLSearchParams();
    if (query.status) search.set("status", query.status);
    if (query.q) search.set("q", query.q);
    search.set("page", String(target));
    return `/admin/leads?${search.toString()}`;
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-3xl font-bold">{t("leads.title")}</h1>
        <p className="text-navy" aria-live="polite">
          {t("leads.count", { count: total })}
        </p>
      </div>

      <form method="get" aria-label={t("leads.filters.label")} className="flex flex-wrap items-end gap-4 rounded-xl bg-white p-4">
        <Select
          name="status"
          label={t("leads.filters.status")}
          defaultValue={query.status ?? ""}
          options={[{ value: "", label: t("leads.filters.allStatuses") }, ...leadStatuses.map((value) => ({ value, label: t(`statuses.${value}`) }))]}
        />
        <Input name="q" type="search" label={t("leads.filters.search")} hint={t("leads.filters.searchHint")} defaultValue={query.q ?? ""} maxLength={100} />
        <Button type="submit" variant="secondary">
          {t("leads.filters.apply")}
        </Button>
      </form>

      {leads.length === 0 ? (
        <p className="rounded-xl bg-white p-6 text-slate">{t("leads.empty")}</p>
      ) : (
        <div className="overflow-x-auto rounded-xl bg-white">
          <table className="w-full min-w-[56rem] text-start text-sm">
            <thead className="border-b border-gray-light">
              <tr>
                {(["received", "contact", "business", "source", "status", "assignedTo", "followUp"] as const).map((column) => (
                  <th key={column} scope="col" className="px-4 py-3 text-start font-semibold">
                    {t(`leads.columns.${column}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {leads.map((lead) => {
                const contactName = lead.contacts[0]?.name ?? t("leads.noBusinessName");
                const overdue = isFollowUpOverdue(lead.nextFollowUpAt, lead.status, now);
                return (
                  <tr key={lead.id} className="border-b border-gray-light last:border-0">
                    <td className="px-4 py-3 whitespace-nowrap">
                      {format.dateTime(lead.createdAt, { dateStyle: "medium", timeStyle: "short" })}
                    </td>
                    <td className="px-4 py-3">
                      <Link href={`/admin/leads/${lead.id}`} className="font-medium text-blue underline underline-offset-4">
                        {contactName}
                      </Link>
                    </td>
                    <td className="px-4 py-3">
                      {lead.businessName ?? <span className="text-slate">{t("leads.noBusinessName")}</span>}
                      <span className="block text-slate">{t(`businessTypes.${lead.businessType}`)}</span>
                    </td>
                    <td className="px-4 py-3">{t(`sources.${lead.source}`)}</td>
                    <td className="px-4 py-3">{t(`statuses.${lead.status}`)}</td>
                    <td className="px-4 py-3">{lead.assignedTo?.name ?? <span className="text-slate">{t("leads.unassigned")}</span>}</td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {lead.nextFollowUpAt ? format.dateTime(lead.nextFollowUpAt, { dateStyle: "medium", timeZone: "UTC" }) : "—"}
                      {overdue ? <span className="ms-2 font-semibold text-error">{t("leads.overdue")}</span> : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {pageCount > 1 ? (
        <nav aria-label={t("leads.pagination.label")} className="flex items-center justify-between gap-4">
          {page > 1 ? (
            <Link href={pageHref(page - 1)} className="min-h-11 content-center font-medium text-blue underline underline-offset-4">
              {t("leads.pagination.previous")}
            </Link>
          ) : (
            <span />
          )}
          <span>{t("leads.pagination.page", { page, pageCount })}</span>
          {page < pageCount ? (
            <Link href={pageHref(page + 1)} className="min-h-11 content-center font-medium text-blue underline underline-offset-4">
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
