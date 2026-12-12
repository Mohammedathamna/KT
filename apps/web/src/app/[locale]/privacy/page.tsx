import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { LegalPage } from "@/components/legal";
import { resolveRouteLocale } from "@/i18n/locale";
import { toLocale } from "@/i18n/routing";
import { pageMetadata, samePathEverywhere } from "@/lib/seo";

interface PageProps {
  params: Promise<{ locale: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const locale = toLocale((await params).locale);
  if (!locale) return {};
  const t = await getTranslations({ locale, namespace: "legal.privacy.meta" });
  return pageMetadata({ locale, paths: samePathEverywhere("/privacy"), title: t("title"), description: t("description") });
}

export default async function Page({ params }: PageProps) {
  await resolveRouteLocale(params);
  return <LegalPage document="privacy" />;
}
