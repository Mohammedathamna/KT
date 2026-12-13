import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { headers } from "next/headers";
import { PageHero, Section } from "@/components/marketing";
import { Card } from "@/components/ui";
import { resolveRouteLocale } from "@/i18n/locale";
import { toLocale } from "@/i18n/routing";
import { CSP_NONCE_HEADER } from "@/lib/csp";
import { pageMetadata, samePathEverywhere } from "@/lib/seo";
import { turnstileSiteKey } from "@/lib/turnstile";
import { AssessmentForm } from "@/modules/assessments";
import { businessTypes } from "@/modules/crm";

interface PageProps {
  params: Promise<{ locale: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const locale = toLocale((await params).locale);
  if (!locale) return {};
  const t = await getTranslations({ locale, namespace: "assessmentPage.meta" });
  return pageMetadata({ locale, paths: samePathEverywhere("/assessment"), title: t("title"), description: t("description") });
}

/** Free website assessment request (milestone M4, decision 0012). */
export default async function AssessmentPage({ params }: PageProps) {
  await resolveRouteLocale(params);
  const t = await getTranslations("assessmentPage");
  const nonce = (await headers()).get(CSP_NONCE_HEADER) ?? undefined;

  return (
    <>
      <PageHero eyebrow={t("eyebrow")} title={t("title")} intro={t("intro")} />
      <Section tone="gray" labelledBy="assessment-form-title">
        <div className="grid items-start gap-6 lg:grid-cols-[2fr_1fr]">
          <Card>
            <h2 id="assessment-form-title" className="text-xl font-bold">
              {t("formTitle")}
            </h2>
            <AssessmentForm businessTypes={businessTypes} turnstileSiteKey={turnstileSiteKey()} nonce={nonce} />
          </Card>
          <Card>
            <h2 className="text-xl font-bold">{t("howTitle")}</h2>
            <ol className="flex list-decimal flex-col gap-2 ps-5 text-slate">
              <li>{t("how.one")}</li>
              <li>{t("how.two")}</li>
              <li>{t("how.three")}</li>
            </ol>
            <p className="text-sm text-slate">{t("passive")}</p>
          </Card>
        </div>
      </Section>
    </>
  );
}
