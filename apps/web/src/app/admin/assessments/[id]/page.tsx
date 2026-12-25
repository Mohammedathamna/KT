import type { Metadata } from "next";
import Link from "next/link";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { ArrowBackIcon, LocalTime } from "@/components/ui";
import { findingCategories, getAssessmentDetail } from "@/modules/assessments";
import { requireAdminPage } from "@/modules/identity";

interface PageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("admin.assessments"))("title") };
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4 rounded-xl bg-white p-5" aria-label={title}>
      <h2 className="text-lg font-bold">{title}</h2>
      {children}
    </section>
  );
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[11rem_1fr] gap-2">
      <dt className="text-slate">{label}</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </div>
  );
}

type Bilingual = { en?: string; ar?: string };

/**
 * One assessment for the team: scores, every finding with its evidence (security and technology
 * observations separately), limitations and engine signals. Read-only (decision 0012).
 */
export default async function AssessmentPage({ params }: PageProps) {
  const actor = await requireAdminPage("assessments.read");
  const assessment = await getAssessmentDetail(actor, (await params).id);
  if (!assessment) notFound();

  const t = await getTranslations("admin");
  const format = await getFormatter();
  const localDay = (value: Date | null) => (value ? <LocalTime iso={value.toISOString()} dateOnly /> : null);
  const locale = (await getLocale()) === "ar" ? "ar" : "en";
  const pick = (value: unknown) => {
    const text = (value ?? {}) as Bilingual;
    return text[locale] ?? text.en ?? "";
  };
  const when = (date: Date | null) => (date ? <LocalTime iso={date.toISOString()} /> : "—");
  const limitations = assessment.limitations as { checked?: string[]; unavailable?: string[]; notes?: string[] };
  const signals = assessment.signals as Record<string, unknown>;

  return (
    <div className="flex flex-col gap-6">
      <Link href="/admin/assessments" className="inline-flex min-h-11 w-fit items-center gap-2 font-medium text-blue underline-offset-4 hover:underline">
        <ArrowBackIcon />
        {t("assessment.back")}
      </Link>
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h1 className="text-3xl font-bold" dir="ltr">
          {assessment.website.host}
        </h1>
        <p className="font-medium">{t(`assessmentStatuses.${assessment.status}`)}</p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
        <div className="flex flex-col gap-6">
          <Panel title={t("assessment.scoresTitle")}>
            <p className="text-sm">
              {t("assessment.overall")}: <strong className="text-2xl tabular-nums">{assessment.overallScore ?? "—"}</strong>
              {assessment.isPartial ? <span className="ms-2 text-slate">{t("assessments.partial")}</span> : null}
            </p>
            <ul className="grid gap-2 text-sm sm:grid-cols-2">
              {assessment.categories.map((item) => (
                <li key={item.category} className="flex justify-between gap-2 rounded-lg bg-gray-light px-3 py-2">
                  <span>
                    {t(`assessment.categories.${item.category}`)} <span>({item.weight}%)</span>
                  </span>
                  <span className="tabular-nums">{item.status === "MEASURED" ? item.score : t("assessment.notMeasured")}</span>
                </li>
              ))}
            </ul>
          </Panel>

          {findingCategories.map((category) => {
            const findings = assessment.findings.filter((finding) => finding.category === category);
            if (findings.length === 0) return null;
            return (
              <Panel key={category} title={`${t(`assessment.categories.${category}`)} (${findings.length})`}>
                <ul className="flex flex-col gap-4 text-sm">
                  {findings.map((finding) => (
                    <li key={finding.id} className="border-s-2 border-gray-light ps-4">
                      <p className="font-semibold">
                        {pick(finding.title)} <span className="ms-1 font-normal text-slate">· {t(`assessment.severities.${finding.severity}`)}</span>
                      </p>
                      <p className="text-slate">{pick(finding.description)}</p>
                      <p className="mt-1 text-xs text-slate" dir="ltr">
                        {finding.code} · {finding.source}
                      </p>
                      {Object.keys(finding.evidence as object).length > 0 ? (
                        <details className="mt-1">
                          <summary className="cursor-pointer text-xs font-medium text-blue">{t("assessment.evidence")}</summary>
                          <pre dir="ltr" className="mt-1 max-h-48 overflow-auto rounded bg-gray-light p-2 text-xs whitespace-pre-wrap">
                            {JSON.stringify(finding.evidence, null, 2)}
                          </pre>
                        </details>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </Panel>
            );
          })}
          {assessment.findings.length === 0 ? <p className="rounded-xl bg-white p-6 text-slate">{t("assessment.noFindings")}</p> : null}
        </div>

        <div className="flex flex-col gap-6">
          <Panel title={t("assessment.detailsTitle")}>
            <dl className="flex flex-col gap-2 text-sm">
              <Detail label={t("assessment.lead")}>
                {assessment.lead ? (
                  <Link href={`/admin/leads/${assessment.lead.id}`} className="text-blue underline underline-offset-4">
                    {assessment.lead.businessName ?? t("assessment.openLead")}
                  </Link>
                ) : assessment.expiresAt ? (
                  t.rich("assessments.unclaimedUntil", { date: () => localDay(assessment.expiresAt) })
                ) : (
                  "—"
                )}
              </Detail>
              {assessment.report ? (
                <Detail label={t("assessment.reportLink")}>
                  <Link href={`/admin/reports/${assessment.report.id}`} className="text-blue underline underline-offset-4">
                    {t("assessment.openReport")}
                  </Link>{" "}
                  ({t(`reportStatuses.${assessment.report.status}`)})
                </Detail>
              ) : null}
              <Detail label={t("assessment.inputUrl")}>
                <span dir="ltr">{assessment.website.inputUrl}</span>
              </Detail>
              <Detail label={t("assessment.finalUrl")}>
                <span dir="ltr">{assessment.finalUrl ?? "—"}</span>
              </Detail>
              <Detail label={t("assessment.reportLanguage")}>{t(`lead.languages.${assessment.locale}`)}</Detail>
              <Detail label={t("assessment.requested")}>{when(assessment.createdAt)}</Detail>
              <Detail label={t("assessment.measured")}>{when(assessment.measuredAt)}</Detail>
              <Detail label={t("assessment.failure")}>
                <span dir="ltr">{assessment.failureCode ?? "—"}</span>
              </Detail>
              <Detail label={t("assessment.versions")}>
                <span dir="ltr">
                  {assessment.engineVersion ?? "—"} / {assessment.scoringVersion ?? "—"}
                </span>
              </Detail>
              <Detail label={t("assessment.hostingCountry")}>{assessment.hostingCountry ?? "—"}</Detail>
              {assessment.reusedFromId ? (
                <Detail label={t("assessment.reusedFrom")}>
                  <Link href={`/admin/assessments/${assessment.reusedFromId}`} className="text-blue underline underline-offset-4">
                    {t("assessment.openOriginal")}
                  </Link>
                </Detail>
              ) : null}
            </dl>
          </Panel>

          <Panel title={t("assessment.limitationsTitle")}>
            <dl className="flex flex-col gap-2 text-sm">
              <Detail label={t("assessment.checked")}>
                <span dir="ltr">{(limitations.checked ?? []).join(", ") || "—"}</span>
              </Detail>
              <Detail label={t("assessment.unavailable")}>
                <span dir="ltr">{(limitations.unavailable ?? []).join(", ") || "—"}</span>
              </Detail>
              <Detail label={t("assessment.notes")}>
                <span dir="ltr">{(limitations.notes ?? []).join(", ") || "—"}</span>
              </Detail>
            </dl>
          </Panel>

          <Panel title={t("assessment.signalsTitle")}>
            <pre dir="ltr" className="overflow-auto rounded bg-gray-light p-2 text-xs whitespace-pre-wrap">
              {JSON.stringify(signals, null, 2)}
            </pre>
            {assessment.artifacts.length > 0 ? (
              <ul className="text-xs text-slate" dir="ltr">
                {assessment.artifacts.map((artifact) => (
                  <li key={artifact.kind}>
                    {artifact.kind} · {format.number(artifact.sizeBytes)} B · {when(artifact.expiresAt)}
                  </li>
                ))}
              </ul>
            ) : null}
          </Panel>
        </div>
      </div>
    </div>
  );
}
