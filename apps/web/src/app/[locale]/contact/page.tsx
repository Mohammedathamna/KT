import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { headers } from "next/headers";
import { assessmentHref } from "@/components/layout/nav-items";
import { PageHero, Section } from "@/components/marketing";
import { ArrowForwardIcon, ButtonLink, Card } from "@/components/ui";
import { resolveRouteLocale } from "@/i18n/locale";
import { toLocale } from "@/i18n/routing";
import { CSP_NONCE_HEADER } from "@/lib/csp";
import { pageMetadata, samePathEverywhere } from "@/lib/seo";
import { turnstileSiteKey } from "@/lib/turnstile";
import { ContactForm } from "@/modules/crm";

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
 * section 14). The form creates a lead for the team (milestone M3, decision 0011).
 */
export default async function ContactPage({ params }: PageProps) {
  await resolveRouteLocale(params);
  const t = await getTranslations("contact");
  const cta = await getTranslations("cta");
  const nonce = (await headers()).get(CSP_NONCE_HEADER) ?? undefined;

  return (
    <>
      <PageHero eyebrow={t("eyebrow")} title={t("title")} intro={t("intro")} />
      <Section tone="gray" labelledBy="contact-options">
        <h2 id="contact-options" className="sr-only">
          {t("eyebrow")}
        </h2>
        <div className="grid items-start gap-6 lg:grid-cols-[2fr_1fr]">
          <Card>
            <h3 className="text-xl font-bold">{t("formTitle")}</h3>
            <p className="text-slate">{t("formIntro")}</p>
            <ContactForm turnstileSiteKey={turnstileSiteKey()} nonce={nonce} />
          </Card>
          <Card>
            <h3 className="text-xl font-bold">{t("assessmentTitle")}</h3>
            <p className="text-slate">{t("assessmentBody")}</p>
            <ButtonLink href={assessmentHref} className="mt-2 w-fit">
              {cta("startAssessment")}
              <ArrowForwardIcon />
            </ButtonLink>
          </Card>
        </div>
      </Section>
    </>
  );
}
