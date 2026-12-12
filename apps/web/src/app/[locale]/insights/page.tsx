import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PageHero, Section } from "@/components/marketing";
import { resolveRouteLocale } from "@/i18n/locale";
import { toLocale } from "@/i18n/routing";
import { pageMetadata, samePathEverywhere } from "@/lib/seo";
import { InsightCard, listInsights } from "@/modules/content";

interface PageProps {
  params: Promise<{ locale: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const locale = toLocale((await params).locale);
  if (!locale) return {};
  const t = await getTranslations({ locale, namespace: "insights.meta" });
  return pageMetadata({ locale, paths: samePathEverywhere("/insights"), title: t("title"), description: t("description") });
}

/** Insights: published articles, newest first. No articles are invented: the page shows an empty state until there are some. */
export default async function InsightsPage({ params }: PageProps) {
  const locale = await resolveRouteLocale(params);
  const t = await getTranslations("insights");
  const articles = await listInsights(locale);

  return (
    <>
      <PageHero eyebrow={t("eyebrow")} title={t("title")} intro={t("intro")} />
      <Section tone="gray" labelledBy="insights-list" className="pt-12 lg:pt-16">
        <h2 id="insights-list" className="sr-only">
          {t("title")}
        </h2>
        {articles.length > 0 ? (
          <ul className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {articles.map((article) => (
              <li key={article.slug}>
                <InsightCard insight={article} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-lg">{t("empty")}</p>
        )}
      </Section>
    </>
  );
}
