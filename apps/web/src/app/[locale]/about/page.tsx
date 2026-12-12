import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { CtaBand, PageHero, Section, SectionHeading } from "@/components/marketing";
import { resolveRouteLocale } from "@/i18n/locale";
import { toLocale } from "@/i18n/routing";
import { pageMetadata, samePathEverywhere } from "@/lib/seo";

interface PageProps {
  params: Promise<{ locale: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const locale = toLocale((await params).locale);
  if (!locale) return {};
  const t = await getTranslations({ locale, namespace: "about.meta" });
  return pageMetadata({ locale, paths: samePathEverywhere("/about"), title: t("title"), description: t("description") });
}

const principles = ["evidence", "honest", "bilingual", "longTerm"] as const;

/**
 * About. No team names, founding dates, client counts or other facts that are not
 * confirmed yet (UX specification section 15).
 */
export default async function AboutPage({ params }: PageProps) {
  await resolveRouteLocale(params);
  const t = await getTranslations("about");

  return (
    <>
      <PageHero eyebrow={t("eyebrow")} title={t("title")} intro={t("intro")} />
      <Section labelledBy="mission-title">
        <div className="grid gap-8 lg:grid-cols-[1fr_2fr]">
          <h2 id="mission-title" className="text-3xl font-bold tracking-tight">
            {t("missionTitle")}
          </h2>
          <p className="text-lg text-pretty">{t("mission")}</p>
        </div>
      </Section>
      <Section tone="gray" labelledBy="principles-title">
        <SectionHeading id="principles-title" tone="gray" title={t("principlesTitle")} />
        <ul className="mt-10 grid gap-6 sm:grid-cols-2">
          {principles.map((key) => (
            <li key={key} className="flex flex-col gap-2 rounded-xl bg-white p-6 shadow-sm">
              <h3 className="text-lg font-bold">{t(`principles.${key}.title`)}</h3>
              <p className="text-slate">{t(`principles.${key}.body`)}</p>
            </li>
          ))}
        </ul>
      </Section>
      <Section labelledBy="platform-title">
        <SectionHeading id="platform-title" title={t("platformTitle")} intro={t("platform")} />
      </Section>
      <CtaBand />
    </>
  );
}
