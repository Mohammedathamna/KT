import type { MetadataRoute } from "next";
import { staticPublicPaths } from "@/components/layout/nav-items";
import { routing } from "@/i18n/routing";
import { logger } from "@/lib/logger";
import { absoluteUrl, type LocalizedPaths, languageAlternates, samePathEverywhere } from "@/lib/seo";
import { listSitemapContent } from "@/modules/content";

// Read at request time: SITE_URL and published content are only known at runtime.
export const dynamic = "force-dynamic";

/** One entry per language version of a page, each listing all its alternates. */
function entriesFor(paths: LocalizedPaths, lastModified?: Date): MetadataRoute.Sitemap {
  const languages = languageAlternates(paths);
  return routing.locales.flatMap((locale) => {
    const path = paths[locale];
    if (path === undefined) return [];
    return [{ url: absoluteUrl(locale, path), ...(lastModified ? { lastModified } : {}), alternates: { languages } }];
  });
}

/** sitemap.xml: fixed pages and published case studies and insights, in both languages. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const fixed = staticPublicPaths.flatMap((path) => entriesFor(samePathEverywhere(path)));

  let content: MetadataRoute.Sitemap = [];
  try {
    content = (await listSitemapContent()).flatMap((item) => {
      const paths: LocalizedPaths = Object.fromEntries(
        Object.entries(item.slugs).map(([locale, slug]) => [locale, `/${item.section}/${slug}`]),
      );
      return entriesFor(paths, item.updatedAt);
    });
  } catch (error) {
    // The fixed pages are still worth serving when the database is unavailable.
    logger.error({ err: error }, "sitemap: could not load published content");
  }

  return [...fixed, ...content];
}
