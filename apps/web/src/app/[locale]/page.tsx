import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import {
  ApproachSection,
  FaqSection,
  Hero,
  ProblemSection,
  ServicesSection,
  SolutionsSection,
  WhySection,
  WorkSection,
} from "@/components/home";
import { CtaBand } from "@/components/marketing";
import { JsonLd } from "@/components/seo";
import { resolveRouteLocale } from "@/i18n/locale";
import { toLocale } from "@/i18n/routing";
import { pageMetadata, samePathEverywhere } from "@/lib/seo";
import { organizationData, websiteData } from "@/lib/structured-data";

interface HomePageProps {
  params: Promise<{ locale: string }>;
}

export async function generateMetadata({ params }: HomePageProps): Promise<Metadata> {
  const locale = toLocale((await params).locale);
  if (!locale) return {};
  const t = await getTranslations({ locale, namespace: "home.meta" });
  return pageMetadata({ locale, paths: samePathEverywhere("/"), title: t("title"), description: t("description"), absoluteTitle: true });
}

/**
 * Homepage (docs/product/HOMEPAGE_DESIGN_SPECIFICATION.md). The "Keep Track technology"
 * section (specification section 10) is left out until the capabilities it describes exist
 * and are tested (decision 0010).
 */
export default async function HomePage({ params }: HomePageProps) {
  const locale = await resolveRouteLocale(params);
  const common = await getTranslations("common");

  return (
    <>
      <JsonLd data={organizationData(locale, common("tagline"))} />
      <JsonLd data={websiteData(locale)} />
      <Hero />
      <ProblemSection />
      <ApproachSection />
      <ServicesSection />
      <SolutionsSection />
      <WorkSection locale={locale} />
      <WhySection />
      <FaqSection />
      <CtaBand />
    </>
  );
}
