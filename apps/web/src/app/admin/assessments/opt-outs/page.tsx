import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Panel } from "@/components/admin/panel";
import { LocalTime } from "@/components/ui";
import { AddOptOutForm, listScanOptOuts, RemoveOptOutForm } from "@/modules/assessments";
import { hasPermission, requireAdminPage } from "@/modules/identity";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("admin.optOuts"))("title") };
}

/** Websites whose owners asked not to be assessed (SECURITY.md section 4). */
export default async function OptOutsPage() {
  const actor = await requireAdminPage("assessments.read");
  const entries = await listScanOptOuts(actor);
  const canWrite = hasPermission(actor, "assessments.write");
  const t = await getTranslations("admin.optOuts");

  return (
    <div className="flex flex-col gap-6">
      <Link href="/admin/assessments" className="w-fit text-sm font-medium text-blue underline">
        {t("back")}
      </Link>
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-bold">{t("title")}</h1>
        <p className="max-w-3xl text-navy">{t("intro")}</p>
      </div>

      {canWrite ? (
        <Panel title={t("addTitle")}>
          <AddOptOutForm />
        </Panel>
      ) : null}

      <Panel title={t("listTitle", { count: entries.length })}>
        {entries.length === 0 ? (
          <p className="text-slate">{t("empty")}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-gray-light">
            {entries.map((entry) => (
              <li key={entry.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="flex flex-col gap-1">
                  <span dir="ltr" className="font-semibold">
                    {entry.host}
                  </span>
                  <span className="text-sm text-slate">
                    {t.rich("added", { date: () => <LocalTime iso={entry.createdAt.toISOString()} dateOnly />, name: entry.createdBy.name })}
                  </span>
                  {entry.note ? <span className="text-sm">{entry.note}</span> : null}
                </div>
                {canWrite ? <RemoveOptOutForm id={entry.id} host={entry.host} /> : null}
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
