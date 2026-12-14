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
import { getServiceCopy } from "@/modules/content";

interface PageProps {
  params: Promise<{ locale: string; service: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale: rawLocale, service: slug } = await params;
  const locale = toLocale(rawLocale);
  const service = findServiceBySlug(slug);
  if (!locale || !service) return {};
  const copy = await getServiceCopy(locale, service.key);
  return pageMetadata({
    locale,
    paths: samePathEverywhere(service.href),
    title: copy.seoTitle ?? copy.title,
    description: copy.seoDescription ?? copy.summary,
  });
}

/** One of the four service pages (decision 0008). Unknown slugs are 404. */
export default async function ServicePage({ params }: PageProps) {
  const locale = await resolveRouteLocale(params);
  const service = findServiceBySlug((await params).service);
  if (!service) notFound();

  const names = await getTranslations("services");
  const nav = await getTranslations("nav");
  const copy = await getServiceCopy(locale, service.key);
  const detail = await getTranslations("serviceDetail");
  const name = copy.title;

  return (
    <>
      <JsonLd data={serviceData(locale, service.href, name, copy.summary)} />
      <PageHero eyebrow={nav("services")} title={name} intro={copy.intro} />
      <Section labelledBy="includes-title">
        <SectionHeading id="includes-title" title={detail("includesTitle")} />
        <ul className="mt-10 grid gap-6 sm:grid-cols-2">
          {copy.includes.map((item, index) => (
            <li key={index} className="flex flex-col gap-2 border-s-4 border-blue ps-5">
              <h3 className="text-lg font-bold">{item.title}</h3>
              <p className="text-slate">{item.body}</p>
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
            <p className="text-lg">{copy.audience}</p>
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
