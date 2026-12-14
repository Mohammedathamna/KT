import { getMessages } from "next-intl/server";
import { cache } from "react";
import type { Locale } from "@/i18n/routing";
import { logger } from "@/lib/logger";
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
import { type ServiceCopy, serviceCopyFromCatalog, serviceCopyFromRow, type ServiceKey } from "./service-copy";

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

const log = logger.child({ component: "content" });

/**
 * A service page's copy (decision 0014): the database row edited in the admin, or the message
 * catalog when there is no complete row for this language or the database cannot be read.
 */
export const getServiceCopy = cache(async (locale: Locale, key: ServiceKey): Promise<ServiceCopy> => {
  try {
    const row = await repository.findServiceTranslation(key, locale);
    const copy = row ? serviceCopyFromRow(row) : null;
    if (copy) return copy;
  } catch (error) {
    log.error({ err: error, key }, "service copy could not be read; using the catalog");
  }
  const messages = (await getMessages({ locale })) as { services?: Record<string, string>; serviceContent?: Record<string, unknown> };
  const fallback = serviceCopyFromCatalog(key, messages.services?.[key] ?? key, messages.serviceContent?.[key]);
  if (!fallback) throw new Error(`No copy for the service ${key} in ${locale}`);
  return fallback;
});
