import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { serviceLinks } from "@/components/layout/nav-items";
import { CtaBand, PageHero, Section, SectionHeading, ServiceCard } from "@/components/marketing";
import { resolveRouteLocale } from "@/i18n/locale";
import { toLocale } from "@/i18n/routing";
import { pageMetadata, samePathEverywhere } from "@/lib/seo";

interface PageProps {
  params: Promise<{ locale: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const locale = toLocale((await params).locale);
  if (!locale) return {};
  const t = await getTranslations({ locale, namespace: "servicesPage.meta" });
  return pageMetadata({ locale, paths: samePathEverywhere("/services"), title: t("title"), description: t("description") });
}

const processSteps = ["discovery", "assessment", "proposal", "modernization", "quality", "launch"] as const;

/** Services overview: the four services and how every project runs (UX specification section 5, step list). */
export default async function ServicesPage({ params }: PageProps) {
  await resolveRouteLocale(params);
  const t = await getTranslations("servicesPage");

  return (
    <>
      <PageHero eyebrow={t("eyebrow")} title={t("title")} intro={t("intro")} />
      <Section tone="gray" labelledBy="services-list" className="pt-12 lg:pt-16">
        <h2 id="services-list" className="sr-only">
          {t("eyebrow")}
        </h2>
        <ul className="grid gap-6 md:grid-cols-2">
          {serviceLinks.map((service) => (
            <li key={service.key}>
              <ServiceCard serviceKey={service.key} />
            </li>
          ))}
        </ul>
      </Section>
      <Section labelledBy="process-title">
        <SectionHeading id="process-title" title={t("processTitle")} intro={t("processIntro")} />
        <ol className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {processSteps.map((step, index) => (
            <li key={step} className="flex flex-col gap-2 rounded-xl bg-gray-light p-6">
              <span aria-hidden="true" className="text-sm font-bold text-blue">
                {String(index + 1).padStart(2, "0")}
              </span>
              <h3 className="text-lg font-bold">{t(`process.${step}.title`)}</h3>
              <p>{t(`process.${step}.body`)}</p>
            </li>
          ))}
        </ol>
      </Section>
      <CtaBand />
    </>
  );
}
