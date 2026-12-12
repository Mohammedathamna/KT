import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { findSolutionBySlug } from "@/components/layout/nav-items";
import { CheckList, CtaBand, PageHero, Section, ServiceCard, type ServiceKey, solutionFocusKeys } from "@/components/marketing";
import { resolveRouteLocale } from "@/i18n/locale";
import { toLocale } from "@/i18n/routing";
import { pageMetadata, samePathEverywhere } from "@/lib/seo";

interface PageProps {
  params: Promise<{ locale: string; solution: string }>;
}

/** Services most relevant to each solution. */
const relatedServices = {
  ecommerce: ["websiteModernization", "technicalExcellence"],
  serviceBusinesses: ["websiteModernization", "continuousOptimization"],
} as const satisfies Record<keyof typeof solutionFocusKeys, readonly ServiceKey[]>;

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale: rawLocale, solution: slug } = await params;
  const locale = toLocale(rawLocale);
  const solution = findSolutionBySlug(slug);
  if (!locale || !solution) return {};
  const names = await getTranslations({ locale, namespace: "solutions" });
  const t = await getTranslations({ locale, namespace: `solutionContent.${solution.key}` });
  return pageMetadata({ locale, paths: samePathEverywhere(solution.href), title: names(solution.key), description: t("summary") });
}

/** An industry solution page (UX specification section 4). Unknown slugs are 404. */
export default async function SolutionPage({ params }: PageProps) {
  await resolveRouteLocale(params);
  const solution = findSolutionBySlug((await params).solution);
  if (!solution) notFound();

  const names = await getTranslations("solutions");
  const nav = await getTranslations("nav");
  const t = await getTranslations(`solutionContent.${solution.key}`);
  const detail = await getTranslations("solutionDetail");

  return (
    <>
      <PageHero eyebrow={nav("solutions")} title={names(solution.key)} intro={t("intro")} />
      <Section labelledBy="focus-title">
        <div className="grid gap-12 lg:grid-cols-2">
          <div className="flex flex-col gap-6">
            <h2 id="focus-title" className="text-3xl font-bold tracking-tight">
              {detail("focusTitle")}
            </h2>
            <CheckList className="text-lg" items={solutionFocusKeys[solution.key].map((key) => t(`focus.${key}`))} />
          </div>
          <div className="flex flex-col gap-4 rounded-xl bg-gray-light p-8">
            <h2 className="text-2xl font-bold">{detail("audienceTitle")}</h2>
            <p className="text-lg">{t("audience")}</p>
          </div>
        </div>
      </Section>
      <Section tone="gray" labelledBy="related-title">
        <h2 id="related-title" className="text-3xl font-bold tracking-tight">
          {detail("servicesTitle")}
        </h2>
        <ul className="mt-10 grid gap-6 md:grid-cols-2">
          {relatedServices[solution.key].map((key) => (
            <li key={key}>
              <ServiceCard serviceKey={key} />
            </li>
          ))}
        </ul>
      </Section>
      <CtaBand />
    </>
  );
}
