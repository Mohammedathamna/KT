import type { Metadata } from "next";
import { type Locale, routing } from "@/i18n/routing";
import { getServerEnv } from "./env";

/**
 * SEO helpers (milestone M2): canonical URLs, hreflang alternates and indexing rules.
 * Paths are locale-free ("/services"); "/" is the homepage.
 */

/** Paths of the same page in each language. Missing languages have no translation. */
export type LocalizedPaths = Partial<Record<Locale, string>>;

/** Absolute URL of a page: SITE_URL + /locale + path. */
export function absoluteUrl(locale: Locale, path: string): string {
  const suffix = path === "/" ? "" : path;
  return `${getServerEnv().SITE_URL}/${locale}${suffix}`;
}

/** The same path in every language (fixed pages). */
export function samePathEverywhere(path: string): LocalizedPaths {
  return Object.fromEntries(routing.locales.map((locale) => [locale, path]));
}

/**
 * hreflang alternates. x-default points to the default language (English, decision 0005)
 * when the page exists in it, otherwise to the first available language.
 */
export function languageAlternates(paths: LocalizedPaths): Record<string, string> {
  const entries = routing.locales.flatMap((locale) => {
    const path = paths[locale];
    return path === undefined ? [] : [[locale, absoluteUrl(locale, path)] as const];
  });
  const fallback = entries.find(([locale]) => locale === routing.defaultLocale) ?? entries[0];
  return Object.fromEntries(fallback ? [...entries, ["x-default", fallback[1]]] : entries);
}

/**
 * Only production is indexed. Local and staging are always noindex (and robots.txt
 * disallows everything), so drafts never reach search engines.
 */
export function isIndexable(): boolean {
  return getServerEnv().APP_ENV === "production";
}

interface PageMetadataInput {
  locale: Locale;
  /** Path of this page in each language; the current language must be present. */
  paths: LocalizedPaths;
  title: string;
  description: string;
  /** Use the title as-is instead of the "%s | Keep Track" template (homepage). */
  absoluteTitle?: boolean;
  type?: "website" | "article";
}

/** Metadata for one page: title, description, canonical, hreflang and Open Graph. */
export function pageMetadata({ locale, paths, title, description, absoluteTitle, type = "website" }: PageMetadataInput): Metadata {
  const path = paths[locale] ?? "/";
  const url = absoluteUrl(locale, path);
  return {
    title: absoluteTitle ? { absolute: title } : title,
    description,
    alternates: { canonical: url, languages: languageAlternates(paths) },
    openGraph: {
      type,
      url,
      title,
      description,
      siteName: "Keep Track",
      locale: locale === "ar" ? "ar_AR" : "en_US",
    },
  };
}
