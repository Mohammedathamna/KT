import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { assessmentHref } from "@/components/layout/nav-items";
import { PageHero, Section } from "@/components/marketing";
import { ArrowForwardIcon, ButtonLink, Card } from "@/components/ui";
import { resolveRouteLocale } from "@/i18n/locale";
import { toLocale } from "@/i18n/routing";
import { pageMetadata, samePathEverywhere } from "@/lib/seo";

interface PageProps {
  params: Promise<{ locale: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const locale = toLocale((await params).locale);
  if (!locale) return {};
  const t = await getTranslations({ locale, namespace: "contact.meta" });
  return pageMetadata({ locale, paths: samePathEverywhere("/contact"), title: t("title"), description: t("description") });
}

/**
 * Contact. No email, phone or address until real ones are confirmed (homepage specification
 * section 14). The contact and consultation forms arrive with lead capture in milestone M3.
 */
export default async function ContactPage({ params }: PageProps) {
  await resolveRouteLocale(params);
  const t = await getTranslations("contact");
  const cta = await getTranslations("cta");

  return (
    <>
      <PageHero eyebrow={t("eyebrow")} title={t("title")} intro={t("intro")} />
      <Section tone="gray" labelledBy="contact-options">
        <h2 id="contact-options" className="sr-only">
          {t("eyebrow")}
        </h2>
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <h3 className="text-xl font-bold">{t("assessmentTitle")}</h3>
            <p className="text-slate">{t("assessmentBody")}</p>
            <ButtonLink href={assessmentHref} className="mt-2 w-fit">
              {cta("startAssessment")}
              <ArrowForwardIcon />
            </ButtonLink>
          </Card>
          <Card>
            <h3 className="text-xl font-bold">{t("formTitle")}</h3>
            <p className="text-slate">{t("formSoon")}</p>
          </Card>
        </div>
      </Section>
    </>
  );
}
