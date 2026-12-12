import type { Locale } from "@/i18n/routing";
import { getServerEnv } from "./env";
import { absoluteUrl } from "./seo";

/**
 * schema.org structured data (milestone M2). Only facts that are true today: no address,
 * phone, ratings or reviews until real ones exist.
 */

const organizationId = () => `${getServerEnv().SITE_URL}/#organization`;

export function organizationData(locale: Locale, slogan: string) {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": organizationId(),
    name: "Keep Track",
    url: absoluteUrl(locale, "/"),
    logo: `${getServerEnv().SITE_URL}/brand/kt-monogram.svg`,
    slogan,
  };
}

export function websiteData(locale: Locale) {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "Keep Track",
    url: absoluteUrl(locale, "/"),
    inLanguage: locale,
    publisher: { "@id": organizationId() },
  };
}

export function serviceData(locale: Locale, path: string, name: string, description: string) {
  return {
    "@context": "https://schema.org",
    "@type": "Service",
    name,
    description,
    url: absoluteUrl(locale, path),
    inLanguage: locale,
    provider: { "@id": organizationId() },
  };
}

export function articleData(locale: Locale, path: string, article: { title: string; summary: string; publishedAt: Date; updatedAt: Date }) {
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: article.title,
    description: article.summary,
    url: absoluteUrl(locale, path),
    inLanguage: locale,
    datePublished: article.publishedAt.toISOString(),
    dateModified: article.updatedAt.toISOString(),
    publisher: { "@id": organizationId() },
    author: { "@id": organizationId() },
  };
}
