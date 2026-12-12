import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { solutionLinks } from "@/components/layout/nav-items";
import { CtaBand, PageHero, Section, SolutionCard } from "@/components/marketing";
import { resolveRouteLocale } from "@/i18n/locale";
import { toLocale } from "@/i18n/routing";
import { pageMetadata, samePathEverywhere } from "@/lib/seo";

interface PageProps {
  params: Promise<{ locale: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const locale = toLocale((await params).locale);
  if (!locale) return {};
  const t = await getTranslations({ locale, namespace: "solutionsPage.meta" });
  return pageMetadata({ locale, paths: samePathEverywhere("/solutions"), title: t("title"), description: t("description") });
}

/** Solutions overview: the two industry solutions. */
export default async function SolutionsPage({ params }: PageProps) {
  await resolveRouteLocale(params);
  const t = await getTranslations("solutionsPage");

  return (
    <>
      <PageHero eyebrow={t("eyebrow")} title={t("title")} intro={t("intro")} />
      <Section tone="gray" labelledBy="solutions-list" className="pt-12 lg:pt-16">
        <h2 id="solutions-list" className="sr-only">
          {t("eyebrow")}
        </h2>
        <ul className="grid gap-6 md:grid-cols-2">
          {solutionLinks.map((solution) => (
            <li key={solution.key}>
              <SolutionCard solutionKey={solution.key} />
            </li>
          ))}
        </ul>
      </Section>
      <CtaBand />
    </>
  );
}
