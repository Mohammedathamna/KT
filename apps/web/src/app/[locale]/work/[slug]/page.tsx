import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import { CtaBand, PageHero, Section } from "@/components/marketing";
import { ArrowBackIcon } from "@/components/ui";
import { resolveRouteLocale } from "@/i18n/locale";
import { Link } from "@/i18n/navigation";
import { toLocale } from "@/i18n/routing";
import { type LocalizedPaths, pageMetadata } from "@/lib/seo";
import { ContentLabel, getCaseStudy, type LocalizedSlugs } from "@/modules/content";

interface PageProps {
  params: Promise<{ locale: string; slug: string }>;
}

function pathsOf(slugs: LocalizedSlugs): LocalizedPaths {
  return Object.fromEntries(Object.entries(slugs).map(([locale, slug]) => [locale, `/work/${slug}`]));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale: rawLocale, slug } = await params;
  const locale = toLocale(rawLocale);
  if (!locale) return {};
  const project = await getCaseStudy(locale, slug);
  if (!project) return {};
  return pageMetadata({
    locale,
    paths: pathsOf(project.slugs),
    title: project.seoTitle ?? project.title,
    description: project.seoDescription ?? project.summary,
    type: "article",
  });
}

/**
 * A project in Our Work. Concept projects and internal demos say so at the top of the page;
 * measured outcomes appear only for client projects, with date and source.
 */
export default async function CaseStudyPage({ params }: PageProps) {
  const locale = await resolveRouteLocale(params);
  const project = await getCaseStudy(locale, (await params).slug);
  if (!project) notFound();

  const t = await getTranslations("work");
  const format = await getFormatter();

  return (
    <>
      <PageHero eyebrow={project.projectType} title={project.title} intro={project.summary}>
        {project.label ? (
          <div className="flex flex-col items-start gap-2">
            <ContentLabel label={project.label} />
            <p className="max-w-3xl text-gray-light">
              {project.label === "concept" ? t("conceptNotice") : t("internalDemoNotice")}
            </p>
          </div>
        ) : null}
      </PageHero>
      <Section labelledBy="project-challenge">
        <div className="grid gap-12 lg:grid-cols-2">
          <div className="flex flex-col gap-3">
            <h2 id="project-challenge" className="text-2xl font-bold">
              {t("challenge")}
            </h2>
            <p className="text-lg text-pretty">{project.challenge}</p>
          </div>
          <div className="flex flex-col gap-3">
            <h2 className="text-2xl font-bold">{t("solution")}</h2>
            <p className="text-lg text-pretty">{project.solution}</p>
          </div>
        </div>
        {project.paragraphs.length > 0 ? (
          <div className="mt-12 flex max-w-3xl flex-col gap-4">
            <h2 className="text-2xl font-bold">{t("details")}</h2>
            {project.paragraphs.map((paragraph) => (
              <p key={paragraph} className="text-lg text-pretty whitespace-pre-line">
                {paragraph}
              </p>
            ))}
          </div>
        ) : null}
        {project.outcomes.length > 0 ? (
          <div className="mt-12 flex flex-col gap-4">
            <h2 className="text-2xl font-bold">{t("outcomes")}</h2>
            <dl className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {project.outcomes.map((outcome) => (
                <div key={outcome.metric} className="flex flex-col gap-1 rounded-xl bg-gray-light p-6">
                  <dt className="font-medium">{outcome.metric}</dt>
                  <dd className="text-3xl font-bold">{outcome.value}</dd>
                  <dd className="text-sm">
                    {t("outcomeSource", {
                      date: format.dateTime(new Date(outcome.measuredAt), { dateStyle: "medium" }),
                      source: outcome.source,
                    })}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        ) : null}
        <Link
          href="/work"
          className="mt-12 inline-flex min-h-11 items-center gap-2 font-medium text-blue underline-offset-4 hover:underline"
        >
          <ArrowBackIcon />
          {t("back")}
        </Link>
      </Section>
      <CtaBand />
    </>
  );
}
