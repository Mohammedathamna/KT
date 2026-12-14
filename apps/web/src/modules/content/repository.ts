import type { Locale } from "@/i18n/routing";
import { getDb } from "@/lib/db";

/**
 * Database access for published content. Every query filters on publication here as well
 * as in the service (rules.ts), so a mistake in one place does not publish a draft.
 */

function publishedWhere(now: Date) {
  return { status: "PUBLISHED" as const, publishedAt: { lte: now } };
}

/** Client projects need the client's permission (also a database CHECK constraint). */
function visibleCaseStudyWhere(now: Date) {
  return {
    ...publishedWhere(now),
    OR: [{ kind: { not: "CLIENT_PROJECT" as const } }, { clientPermissionAt: { not: null } }],
  };
}

export function findCaseStudies(locale: Locale, now: Date) {
  return getDb().caseStudy.findMany({
    where: { ...visibleCaseStudyWhere(now), translations: { some: { locale } } },
    orderBy: [{ sortOrder: "asc" }, { publishedAt: "desc" }],
    include: { translations: { where: { locale } } },
  });
}

export function findCaseStudyBySlug(locale: Locale, slug: string, now: Date) {
  return getDb().caseStudy.findFirst({
    where: { ...visibleCaseStudyWhere(now), translations: { some: { locale, slug } } },
    // All locales: the page needs the other language's slug for hreflang and the language switch.
    include: { translations: true },
  });
}

export function findInsights(locale: Locale, now: Date) {
  return getDb().insightPost.findMany({
    where: { ...publishedWhere(now), translations: { some: { locale } } },
    orderBy: { publishedAt: "desc" },
    include: { translations: { where: { locale } } },
  });
}

export function findInsightBySlug(locale: Locale, slug: string, now: Date) {
  return getDb().insightPost.findFirst({
    where: { ...publishedWhere(now), translations: { some: { locale, slug } } },
    include: { translations: true },
  });
}

/** Slugs per locale of everything that is published, for the sitemap. */
export async function findPublishedSlugs(now: Date) {
  const db = getDb();
  const select = { updatedAt: true, translations: { select: { locale: true, slug: true } } } as const;
  const [caseStudies, insights] = await Promise.all([
    db.caseStudy.findMany({ where: visibleCaseStudyWhere(now), select }),
    db.insightPost.findMany({ where: publishedWhere(now), select }),
  ]);
  return { caseStudies, insights };
}

/** One service page's copy in one language (decision 0014). */
export function findServiceTranslation(key: string, locale: Locale) {
  return getDb().serviceTranslation.findFirst({
    where: { locale, service: { key } },
    select: { title: true, summary: true, intro: true, deliverables: true, includes: true, audience: true, seoTitle: true, seoDescription: true },
  });
}
