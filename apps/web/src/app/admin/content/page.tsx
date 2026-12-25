import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { LocalTime } from "@/components/ui";
import { listContentForAdmin } from "@/modules/content";
import { requireAdminPage } from "@/modules/identity";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("admin.content"))("title") };
}

function Panel({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4 rounded-xl bg-white p-5" aria-label={title}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

/** Content management overview (decision 0014): services, case studies and articles. */
export default async function ContentPage() {
  const actor = await requireAdminPage("content.write");
  const { caseStudies, insights, services } = await listContentForAdmin(actor);
  const t = await getTranslations("admin.content");
  const localDay = (value: Date | null) => (value ? <LocalTime iso={value.toISOString()} dateOnly /> : null);
  const linkClass = "font-medium text-blue underline underline-offset-4";
  const titleOf = (translations: { locale: string; title: string }[]) =>
    translations.find((row) => row.locale === "en")?.title ?? translations[0]?.title ?? t("untitled");
  const missing = (translations: { locale: string }[]) =>
    (["en", "ar"] as const).filter((code) => !translations.some((row) => row.locale === code)).map((code) => t("missingLanguage", { language: t(`languages.${code}`) }));

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-bold">{t("title")}</h1>
        <p className="text-navy">{t("intro")}</p>
      </div>

      <Panel title={t("servicesTitle")}>
        <ul className="flex flex-col gap-2 text-sm">
          {services.map((service) => (
            <li key={service.key} className="flex flex-wrap justify-between gap-2">
              <Link href={`/admin/content/services/${service.key}`} className={linkClass}>
                {service.translations.length > 0 ? titleOf(service.translations) : service.key}
              </Link>
              {service.updatedAt ? <span className="text-slate">{t.rich("updated", { date: () => localDay(service.updatedAt) })}</span> : null}
            </li>
          ))}
        </ul>
      </Panel>

      <Panel
        title={t("caseStudiesTitle")}
        action={
          <Link href="/admin/content/case-studies/new" className={linkClass}>
            {t("newCaseStudy")}
          </Link>
        }
      >
        <ul className="flex flex-col gap-2 text-sm">
          {caseStudies.map((item) => (
            <li key={item.id} className="flex flex-wrap justify-between gap-2">
              <Link href={`/admin/content/case-studies/${item.id}`} className={linkClass}>
                {titleOf(item.translations)}
              </Link>
              <span>
                {t(`statuses.${item.status}`)} · {t(`kinds.${item.kind}`)}
                {missing(item.translations).map((text) => (
                  <span key={text} className="ms-2 text-slate">
                    · {text}
                  </span>
                ))}
              </span>
            </li>
          ))}
        </ul>
      </Panel>

      <Panel
        title={t("insightsTitle")}
        action={
          <Link href="/admin/content/insights/new" className={linkClass}>
            {t("newInsight")}
          </Link>
        }
      >
        {insights.length === 0 ? <p className="text-sm text-slate">—</p> : null}
        <ul className="flex flex-col gap-2 text-sm">
          {insights.map((item) => (
            <li key={item.id} className="flex flex-wrap justify-between gap-2">
              <Link href={`/admin/content/insights/${item.id}`} className={linkClass}>
                {titleOf(item.translations)}
              </Link>
              <span>
                {t(`statuses.${item.status}`)}
                {missing(item.translations).map((text) => (
                  <span key={text} className="ms-2 text-slate">
                    · {text}
                  </span>
                ))}
              </span>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}
