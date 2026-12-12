import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { CtaBand, PageHero, Section } from "@/components/marketing";
import { resolveRouteLocale } from "@/i18n/locale";
import { toLocale } from "@/i18n/routing";
import { pageMetadata, samePathEverywhere } from "@/lib/seo";
import { CaseStudyCard, listCaseStudies } from "@/modules/content";

interface PageProps {
  params: Promise<{ locale: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const locale = toLocale((await params).locale);
  if (!locale) return {};
  const t = await getTranslations({ locale, namespace: "work.meta" });
  return pageMetadata({ locale, paths: samePathEverywhere("/work"), title: t("title"), description: t("description") });
}

/** Our Work: published case studies from the content module, each with its label. */
export default async function WorkPage({ params }: PageProps) {
  const locale = await resolveRouteLocale(params);
  const t = await getTranslations("work");
  const projects = await listCaseStudies(locale);

  return (
    <>
      <PageHero eyebrow={t("eyebrow")} title={t("title")} intro={t("intro")} />
      <Section tone="gray" labelledBy="work-list" className="pt-12 lg:pt-16">
        <h2 id="work-list" className="sr-only">
          {t("eyebrow")}
        </h2>
        {projects.length > 0 ? (
          <ul className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {projects.map((project) => (
              <li key={project.slug}>
                <CaseStudyCard caseStudy={project} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-lg">{t("empty")}</p>
        )}
      </Section>
      <CtaBand />
    </>
  );
}
