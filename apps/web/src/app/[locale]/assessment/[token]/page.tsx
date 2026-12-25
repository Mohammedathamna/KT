import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { PageHero, Section } from "@/components/marketing";
import { resolveRouteLocale } from "@/i18n/locale";
import { toLocale } from "@/i18n/routing";
import { CSP_NONCE_HEADER } from "@/lib/csp";
import { turnstileSiteKey } from "@/lib/turnstile";
import { AssessmentStatus, getPublicAssessment } from "@/modules/assessments";

interface PageProps {
  params: Promise<{ locale: string; token: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const locale = toLocale((await params).locale);
  if (!locale) return {};
  const t = await getTranslations({ locale, namespace: "assessmentStatus" });
  // Private page: reached only through the link given after the form. Never indexed or shared.
  return { title: t("metaTitle"), robots: { index: false, follow: false }, referrer: "no-referrer" };
}

/** The visitor's assessment status and results (decision 0012, item 8) and the report request (decision 0017). */
export default async function AssessmentStatusPage({ params }: PageProps) {
  await resolveRouteLocale(params);
  const { token } = await params;
  const assessment = await getPublicAssessment(token);
  if (!assessment) notFound();
  const t = await getTranslations("assessmentStatus");
  const nonce = (await headers()).get(CSP_NONCE_HEADER) ?? undefined;

  return (
    <>
      <PageHero eyebrow={t("eyebrow")} title={t("title")} intro={t("intro", { site: assessment.website.host })} />
      <Section tone="gray" labelledBy="assessment-result">
        <h2 id="assessment-result" className="sr-only">
          {t("title")}
        </h2>
        <AssessmentStatus assessment={assessment} token={token} turnstileSiteKey={turnstileSiteKey()} nonce={nonce} />
      </Section>
    </>
  );
}
