import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { Section } from "@/components/marketing";
import { Alert, PrintButton } from "@/components/ui";
import { resolveRouteLocale } from "@/i18n/locale";
import { toLocale } from "@/i18n/routing";
import { getSharedReport, ReportView } from "@/modules/reports";

interface PageProps {
  params: Promise<{ locale: string; token: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const locale = toLocale((await params).locale);
  if (!locale) return {};
  const t = await getTranslations({ locale, namespace: "report" });
  // Private page: reached only through the emailed link. Never indexed, no referrer.
  return { title: t("metaTitle"), robots: { index: false, follow: false }, referrer: "no-referrer" };
}

// Every visit is counted and checked against expiry and revocation.
export const dynamic = "force-dynamic";

/** The visitor's report (decision 0013, item 6). Printing it gives the PDF (item 7). */
export default async function SharedReportPage({ params }: PageProps) {
  const locale = await resolveRouteLocale(params);
  const { token } = await params;
  const report = await getSharedReport(token);

  if (!report) {
    const t = await getTranslations("report.unavailablePage");
    return (
      <Section tone="gray" labelledBy="report-unavailable">
        <Alert tone="info">
          <h1 id="report-unavailable" className="text-xl font-bold">
            {t("title")}
          </h1>
          <p className="mt-2">{t("body")}</p>
        </Alert>
      </Section>
    );
  }
  // A report is written in one language: show it under that language's address.
  if (report.locale !== locale) redirect(`/${report.locale}/reports/${token}`);

  const t = await getTranslations("report");
  const format = await getFormatter();
  const { assessment } = report;
  return (
    <Section tone="white" labelledBy="report-title">
      <div className="mx-auto flex max-w-4xl flex-col gap-6">
        <div className="flex flex-wrap items-center gap-3 print:hidden">
          <PrintButton label={t("print")} />
          <p className="text-sm text-slate">{t("printHint")}</p>
        </div>
        <ReportView
          locale={report.locale}
          host={assessment.website.host}
          measuredAt={assessment.measuredAt}
          overallScore={assessment.overallScore}
          isPartial={assessment.isPartial}
          categories={assessment.categories}
          limitations={assessment.limitations as { checked?: string[]; unavailable?: string[] }}
          findings={assessment.findings}
          content={report.content}
          note={<p className="text-sm print:hidden">{t("validUntil", { date: format.dateTime(report.expiresAt, { dateStyle: "long" }) })}</p>}
        />
      </div>
    </Section>
  );
}
