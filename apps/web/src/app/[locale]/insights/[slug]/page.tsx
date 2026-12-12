import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import { JsonLd } from "@/components/seo";
import { ArrowBackIcon, Container } from "@/components/ui";
import { resolveRouteLocale } from "@/i18n/locale";
import { Link } from "@/i18n/navigation";
import { toLocale } from "@/i18n/routing";
import { type LocalizedPaths, pageMetadata } from "@/lib/seo";
import { articleData } from "@/lib/structured-data";
import { getInsight, type LocalizedSlugs } from "@/modules/content";

interface PageProps {
  params: Promise<{ locale: string; slug: string }>;
}

function pathsOf(slugs: LocalizedSlugs): LocalizedPaths {
  return Object.fromEntries(Object.entries(slugs).map(([locale, slug]) => [locale, `/insights/${slug}`]));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale: rawLocale, slug } = await params;
  const locale = toLocale(rawLocale);
  if (!locale) return {};
  const article = await getInsight(locale, slug);
  if (!article) return {};
  return pageMetadata({
    locale,
    paths: pathsOf(article.slugs),
    title: article.seoTitle ?? article.title,
    description: article.seoDescription ?? article.summary,
    type: "article",
  });
}

/** One article. Content is plain text rendered as paragraphs (no HTML from the database). */
export default async function InsightPage({ params }: PageProps) {
  const locale = await resolveRouteLocale(params);
  const slug = (await params).slug;
  const article = await getInsight(locale, slug);
  if (!article) notFound();

  const t = await getTranslations("insights");
  const format = await getFormatter();

  return (
    <Container className="py-16 lg:py-20">
      <JsonLd data={articleData(locale, `/insights/${slug}`, article)} />
      <article className="mx-auto flex max-w-3xl flex-col gap-6">
        <header className="flex flex-col gap-3">
          <p className="text-slate">
            {t("published", { date: format.dateTime(article.publishedAt, { dateStyle: "long" }) })}
          </p>
          <h1 className="text-4xl font-bold tracking-tight text-balance">{article.title}</h1>
          <p className="text-xl text-slate">{article.summary}</p>
        </header>
        {article.paragraphs.map((paragraph) => (
          <p key={paragraph} className="text-lg text-pretty whitespace-pre-line">
            {paragraph}
          </p>
        ))}
        <Link
          href="/insights"
          className="inline-flex min-h-11 items-center gap-2 font-medium text-blue underline-offset-4 hover:underline"
        >
          <ArrowBackIcon />
          {t("back")}
        </Link>
      </article>
    </Container>
  );
}
