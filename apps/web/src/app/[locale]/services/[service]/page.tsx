import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { findServiceBySlug, serviceLinks } from "@/components/layout/nav-items";
import { CtaBand, PageHero, Section, SectionHeading } from "@/components/marketing";
import { JsonLd } from "@/components/seo";
import { ArrowForwardIcon } from "@/components/ui";
import { resolveRouteLocale } from "@/i18n/locale";
import { Link } from "@/i18n/navigation";
import { toLocale } from "@/i18n/routing";
import { pageMetadata, samePathEverywhere } from "@/lib/seo";
import { serviceData } from "@/lib/structured-data";

interface PageProps {
  params: Promise<{ locale: string; service: string }>;
}

/** What each service includes, in display order (keys of serviceContent.<service>.includes). */
const includesKeys = {
  websiteAssessment: ["measure", "explain", "prioritize", "limits"],
  websiteModernization: ["experience", "design", "build", "bilingual"],
  technicalExcellence: ["performance", "accessibility", "seo", "quality"],
  continuousOptimization: ["monitor", "maintain", "improve", "report"],
} as const;

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale: rawLocale, service: slug } = await params;
  const locale = toLocale(rawLocale);
  const service = findServiceBySlug(slug);
  if (!locale || !service) return {};
  const names = await getTranslations({ locale, namespace: "services" });
  const t = await getTranslations({ locale, namespace: `serviceContent.${service.key}` });
  return pageMetadata({ locale, paths: samePathEverywhere(service.href), title: names(service.key), description: t("summary") });
}

/** One of the four service pages (decision 0008). Unknown slugs are 404. */
export default async function ServicePage({ params }: PageProps) {
  const locale = await resolveRouteLocale(params);
  const service = findServiceBySlug((await params).service);
  if (!service) notFound();

  const names = await getTranslations("services");
  const nav = await getTranslations("nav");
  const t = await getTranslations(`serviceContent.${service.key}`);
  const detail = await getTranslations("serviceDetail");
  const name = names(service.key);

  return (
    <>
      <JsonLd data={serviceData(locale, service.href, name, t("summary"))} />
      <PageHero eyebrow={nav("services")} title={name} intro={t("intro")} />
      <Section labelledBy="includes-title">
        <SectionHeading id="includes-title" title={detail("includesTitle")} />
        <ul className="mt-10 grid gap-6 sm:grid-cols-2">
          {includesKeys[service.key].map((key) => (
            <li key={key} className="flex flex-col gap-2 border-s-4 border-blue ps-5">
              <h3 className="text-lg font-bold">{t(`includes.${key}.title`)}</h3>
              <p className="text-slate">{t(`includes.${key}.body`)}</p>
            </li>
          ))}
        </ul>
      </Section>
      <Section tone="gray" labelledBy="audience-title">
        <div className="grid gap-12 lg:grid-cols-[2fr_1fr]">
          <div className="flex flex-col gap-4">
            <h2 id="audience-title" className="text-3xl font-bold tracking-tight">
              {detail("audienceTitle")}
            </h2>
            <p className="text-lg">{t("audience")}</p>
          </div>
          <nav aria-labelledby="other-services-title" className="flex flex-col gap-3">
            <h2 id="other-services-title" className="text-lg font-bold">
              {detail("otherServices")}
            </h2>
            <ul className="flex flex-col gap-1">
              {serviceLinks
                .filter((other) => other.key !== service.key)
                .map((other) => (
                  <li key={other.key}>
                    <Link
                      href={other.href}
                      className="inline-flex min-h-11 items-center gap-2 font-medium text-blue underline-offset-4 hover:underline"
                    >
                      {names(other.key)}
                      <ArrowForwardIcon />
                    </Link>
                  </li>
                ))}
            </ul>
          </nav>
        </div>
      </Section>
      <CtaBand />
    </>
  );
}
