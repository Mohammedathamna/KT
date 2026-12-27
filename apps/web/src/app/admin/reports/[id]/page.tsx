import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { Alert, ArrowBackIcon, LocalTime } from "@/components/ui";
import { hasPermission, requireAdminPage } from "@/modules/identity";
import { getReportForReview, ReportActionsPanel, ReportEditForm, ReportView, sendProblemOf, workState } from "@/modules/reports";

interface PageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("admin.reports"))("title") };
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4 rounded-xl bg-white p-5" aria-label={title}>
      <h2 className="text-lg font-bold">{title}</h2>
      {children}
    </section>
  );
}

/**
 * Review of one report (decision 0013, item 5): the report as the visitor will see it, the
 * texts to edit, and approve-and-send. Who wrote it, with which prompt, and its links.
 */
export default async function ReportReviewPage({ params }: PageProps) {
  const actor = await requireAdminPage("reports.read");
  const report = await getReportForReview(actor, (await params).id);
  if (!report) notFound();

  const canReview = hasPermission(actor, "reports.review");
  const t = await getTranslations("admin");
  const when = (date: Date | null) => (date ? <LocalTime iso={date.toISOString()} /> : null);
  const usage = report.usage as { inputTokens?: number; outputTokens?: number; attempts?: number };
  const now = new Date();
  const activeLink = report.shareLinks.some((link) => !link.revokedAt && link.expiresAt > now);
  const { assessment } = report;

  return (
    <div className="flex flex-col gap-6">
      <Link href="/admin/reports" className="inline-flex min-h-11 w-fit items-center gap-2 font-medium text-blue underline-offset-4 hover:underline">
        <ArrowBackIcon />
        {t("report.back")}
      </Link>
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h1 className="text-3xl font-bold" dir="ltr">
          {assessment.website.host}
        </h1>
        <p className="font-medium">{t(`reportStatuses.${report.status}`)}</p>
      </div>

      <div className="grid items-start gap-6 xl:grid-cols-[3fr_2fr]">
        <Panel title={t("report.previewTitle")}>
          {report.content ? (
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
            />
          ) : (
            <p className="text-slate">{t("report.noContent")}</p>
          )}
        </Panel>

        <div className="flex flex-col gap-6">
          <Panel title={t("report.actionsTitle")}>
            <dl className="flex flex-col gap-1 text-sm">
              <div>
                <dt className="inline text-slate">{t("report.writer")}: </dt>
                <dd className="inline" dir="ltr">
                  {report.model === "template" ? t("report.template") : (report.model ?? "—")}
                </dd>
              </div>
              {report.promptVersion ? (
                <div>
                  <dt className="inline text-slate">{t("report.prompt")}: </dt>
                  <dd className="inline" dir="ltr">
                    {report.promptVersion}
                  </dd>
                </div>
              ) : null}
              <dd>{t("report.usage", { input: usage.inputTokens ?? 0, output: usage.outputTokens ?? 0, attempts: usage.attempts ?? 0 })}</dd>
              {report.editedAt && report.editedBy ? <dd>{t.rich("report.edited", { name: report.editedBy.name, date: () => when(report.editedAt) })}</dd> : null}
              {report.approvedAt && report.approvedBy ? <dd>{t.rich("report.approved", { name: report.approvedBy.name, date: () => when(report.approvedAt) })}</dd> : null}
              {report.sentAt ? <dd>{t.rich("report.sentAt", { date: () => when(report.sentAt) })}</dd> : null}
            </dl>
            {report.status === "FAILED" && report.failureReason ? (
              <Alert tone="error">
                {t("report.failure")}: <span dir="ltr">{report.failureReason}</span>
              </Alert>
            ) : null}
            <p className="flex flex-wrap gap-4 text-sm">
              <Link href={`/admin/assessments/${assessment.id}`} className="text-blue underline underline-offset-4">
                {t("report.assessment")}
              </Link>
              {assessment.lead ? (
                <Link href={`/admin/leads/${assessment.lead.id}`} className="text-blue underline underline-offset-4">
                  {t("report.lead")}
                </Link>
              ) : null}
            </p>
            {canReview ? (
              <ReportActionsPanel
                reportId={report.id}
                status={report.status}
                hasActiveLink={activeLink}
                work={workState(report, now)}
                sendProblem={sendProblemOf(report.failureReason)}
                sentAt={report.sentAt?.toISOString() ?? null}
              />
            ) : (
              <p className="text-sm text-slate">{t("report.readOnly")}</p>
            )}
          </Panel>

          {report.shareLinks.length > 0 ? (
            <Panel title={t("report.links")}>
              <ul className="flex flex-col gap-1 text-sm">
                {report.shareLinks.map((link) => (
                  <li key={link.id}>
                    {t.rich("report.linkRow", { created: () => when(link.createdAt), expires: () => when(link.expiresAt), views: link.viewCount })}
                    {link.revokedAt ? <span className="ms-2 font-semibold">({t("report.revoked")})</span> : null}
                  </li>
                ))}
              </ul>
            </Panel>
          ) : null}

          {canReview && report.status === "DRAFT" && report.content ? (
            <Panel title={t("report.editTitle")}>
              <ReportEditForm reportId={report.id} content={report.content} dir={report.locale === "ar" ? "rtl" : "ltr"} />
            </Panel>
          ) : null}
        </div>
      </div>
    </div>
  );
}
