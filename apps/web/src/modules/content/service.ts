import { cache } from "react";
import type { Locale } from "@/i18n/routing";
import * as repository from "./repository";
import {
  type CaseStudyLabel,
  caseStudyLabel,
  isCaseStudyVisible,
  isPublished,
  publishableOutcomes,
  toParagraphs,
} from "./rules";
import type { MeasuredOutcome } from "./schemas";
import { slugSchema } from "./schemas";

/** Slug of the same item in each language that has a translation. */
export type LocalizedSlugs = Partial<Record<Locale, string>>;

export interface CaseStudySummary {
  slug: string;
  title: string;
  projectType: string;
  summary: string;
  label: CaseStudyLabel | null;
}

export interface CaseStudyDetail extends CaseStudySummary {
  challenge: string;
  solution: string;
  paragraphs: string[];
  outcomes: MeasuredOutcome[];
  slugs: LocalizedSlugs;
  seoTitle: string | null;
  seoDescription: string | null;
  publishedAt: Date;
  updatedAt: Date;
}

export interface InsightSummary {
  slug: string;
  title: string;
  summary: string;
  publishedAt: Date;
}

export interface InsightDetail extends InsightSummary {
  paragraphs: string[];
  slugs: LocalizedSlugs;
  seoTitle: string | null;
  seoDescription: string | null;
  updatedAt: Date;
}

export interface SitemapContent {
  section: "work" | "insights";
  slugs: LocalizedSlugs;
  updatedAt: Date;
}

function slugsOf(translations: { locale: Locale; slug: string }[]): LocalizedSlugs {
  return Object.fromEntries(translations.map((translation) => [translation.locale, translation.slug]));
}

/** Published case studies (Our Work) in one language, in display order. */
export const listCaseStudies = cache(async (locale: Locale): Promise<CaseStudySummary[]> => {
  const now = new Date();
  const rows = await repository.findCaseStudies(locale, now);
  return rows.flatMap((row) => {
    const translation = row.translations[0];
    if (!translation || !isCaseStudyVisible(row, now)) return [];
    return [
      {
        slug: translation.slug,
        title: translation.title,
        projectType: translation.projectType,
        summary: translation.summary,
        label: caseStudyLabel(row.kind),
      },
    ];
  });
});

/** One published case study, or null (unknown slug, draft, or not translated). */
export const getCaseStudy = cache(async (locale: Locale, slug: string): Promise<CaseStudyDetail | null> => {
  if (!slugSchema.safeParse(slug).success) return null;
  const now = new Date();
  const row = await repository.findCaseStudyBySlug(locale, slug, now);
  const translation = row?.translations.find((candidate) => candidate.locale === locale);
  if (!row || !translation || !row.publishedAt || !isCaseStudyVisible(row, now)) return null;

  return {
    slug: translation.slug,
    title: translation.title,
    projectType: translation.projectType,
    summary: translation.summary,
    label: caseStudyLabel(row.kind),
    challenge: translation.challenge,
    solution: translation.solution,
    paragraphs: toParagraphs(translation.body),
    outcomes: publishableOutcomes(row.kind, row.measuredOutcomes),
    slugs: slugsOf(row.translations),
    seoTitle: translation.seoTitle,
    seoDescription: translation.seoDescription,
    publishedAt: row.publishedAt,
    updatedAt: row.updatedAt,
  };
});

/** Published articles in one language, newest first. */
export const listInsights = cache(async (locale: Locale): Promise<InsightSummary[]> => {
  const now = new Date();
  const rows = await repository.findInsights(locale, now);
  return rows.flatMap((row) => {
    const translation = row.translations[0];
    if (!translation || !row.publishedAt || !isPublished(row, now)) return [];
    return [{ slug: translation.slug, title: translation.title, summary: translation.summary, publishedAt: row.publishedAt }];
  });
});

/** One published article, or null. */
export const getInsight = cache(async (locale: Locale, slug: string): Promise<InsightDetail | null> => {
  if (!slugSchema.safeParse(slug).success) return null;
  const now = new Date();
  const row = await repository.findInsightBySlug(locale, slug, now);
  const translation = row?.translations.find((candidate) => candidate.locale === locale);
  if (!row || !translation || !row.publishedAt || !isPublished(row, now)) return null;

  return {
    slug: translation.slug,
    title: translation.title,
    summary: translation.summary,
    publishedAt: row.publishedAt,
    paragraphs: toParagraphs(translation.body),
    slugs: slugsOf(row.translations),
    seoTitle: translation.seoTitle,
    seoDescription: translation.seoDescription,
    updatedAt: row.updatedAt,
  };
});

/** Everything published, with its slug in each language (sitemap.xml). */
export async function listSitemapContent(): Promise<SitemapContent[]> {
  const { caseStudies, insights } = await repository.findPublishedSlugs(new Date());
  return [
    ...caseStudies.map((row) => ({ section: "work" as const, slugs: slugsOf(row.translations), updatedAt: row.updatedAt })),
    ...insights.map((row) => ({ section: "insights" as const, slugs: slugsOf(row.translations), updatedAt: row.updatedAt })),
  ];
}
