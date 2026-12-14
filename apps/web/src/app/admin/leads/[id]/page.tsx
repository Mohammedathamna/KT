import type { Metadata } from "next";
import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { ArrowBackIcon } from "@/components/ui";
import { getLeadAssessments } from "@/modules/assessments";
import { getLeadDetail, LeadAssignmentForm, LeadFollowUpForm, LeadNoteForm, LeadStatusForm } from "@/modules/crm";
import { hasPermission, listTeamMembers, requireAdminPage } from "@/modules/identity";

interface PageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("admin.leads"))("title") };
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
    <div className="grid grid-cols-[10rem_1fr] gap-2">
      <dt className="text-slate">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

/** One lead: contact, details, message, status, assignment, follow-up, notes and history. */
export default async function LeadPage({ params }: PageProps) {
  const actor = await requireAdminPage("crm.read");
  const lead = await getLeadDetail(actor, (await params).id);
  if (!lead) notFound();

  const canWrite = hasPermission(actor, "crm.write");
  const team = canWrite ? await listTeamMembers(actor) : [];
  const assessments = hasPermission(actor, "assessments.read") ? await getLeadAssessments(actor, lead.id) : null;
  const t = await getTranslations("admin");
  const format = await getFormatter();
  const primary = lead.contacts[0];
  const notGiven = <span className="text-slate">{t("lead.notGiven")}</span>;

  return (
    <div className="flex flex-col gap-6">
      <Link href="/admin/leads" className="inline-flex min-h-11 w-fit items-center gap-2 font-medium text-blue underline-offset-4 hover:underline">
        <ArrowBackIcon />
        {t("lead.back")}
      </Link>
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h1 className="text-3xl font-bold">{primary?.name ?? lead.businessName ?? t("lead.notGiven")}</h1>
        <p className="font-medium">{t(`statuses.${lead.status}`)}</p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
        <div className="flex flex-col gap-6">
          <Panel title={t("lead.contactTitle")}>
            <dl className="flex flex-col gap-2 text-sm">
              <Detail label={t("lead.name")}>{primary?.name ?? notGiven}</Detail>
              <Detail label={t("lead.email")}>
                {primary ? (
                  <a dir="ltr" href={`mailto:${primary.email}`} className="text-blue underline underline-offset-4">
                    {primary.email}
                  </a>
                ) : (
                  notGiven
                )}
              </Detail>
              <Detail label={t("lead.phone")}>{primary?.phone ? <span dir="ltr">{primary.phone}</span> : notGiven}</Detail>
            </dl>
          </Panel>

          <Panel title={t("lead.detailsTitle")}>
            <dl className="flex flex-col gap-2 text-sm">
              <Detail label={t("lead.source")}>{t(`sources.${lead.source}`)}</Detail>
              <Detail label={t("lead.businessType")}>
                {lead.businessName ? `${lead.businessName} · ` : ""}
                {t(`businessTypes.${lead.businessType}`)}
              </Detail>
              <Detail label={t("lead.country")}>{lead.country ?? notGiven}</Detail>
              <Detail label={t("lead.language")}>{t(`lead.languages.${lead.locale}`)}</Detail>
              <Detail label={t("lead.received")}>{format.dateTime(lead.createdAt, { dateStyle: "long", timeStyle: "short" })}</Detail>
              <Detail label={t("lead.consent")}>{format.dateTime(lead.consentAt, { dateStyle: "long", timeStyle: "short" })}</Detail>
            </dl>
          </Panel>

          <Panel title={t("lead.objectiveTitle")}>
            <p className="text-sm whitespace-pre-line">{lead.objective ?? t("lead.notGiven")}</p>
          </Panel>

          {assessments && assessments.length > 0 ? (
            <Panel title={t("lead.assessmentsTitle")}>
              <ul className="flex flex-col gap-2 text-sm">
                {assessments.map((assessment) => (
                  <li key={assessment.id} className="flex flex-wrap justify-between gap-2">
                    <Link href={`/admin/assessments/${assessment.id}`} dir="ltr" className="text-blue underline underline-offset-4">
                      {assessment.website.host}
                    </Link>
                    <span>
                      {t(`assessmentStatuses.${assessment.status}`)}
                      {assessment.overallScore !== null ? <span className="ms-2 font-semibold tabular-nums">{assessment.overallScore}</span> : null}
                      <span className="ms-2 text-slate">{format.dateTime(assessment.createdAt, { dateStyle: "medium" })}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </Panel>
          ) : null}

          <Panel title={t("lead.activityTitle")}>
            <ol className="flex flex-col gap-4 text-sm">
              {lead.activities.map((activity) => {
                const meta = (activity.metadata ?? {}) as Record<string, string | undefined>;
                const when = format.dateTime(activity.occurredAt, { dateStyle: "medium", timeStyle: "short" });
                const who = activity.author ? t("lead.activity.by", { name: activity.author.name }) : t("lead.activity.system");
                let text: ReactNode;
                if (activity.type === "STATUS_CHANGE" && meta.from && meta.to) {
                  text = (
                    <>
                      {t("lead.activity.statusChanged", {
                        from: t(`statuses.${meta.from as typeof lead.status}`),
                        to: t(`statuses.${meta.to as typeof lead.status}`),
                      })}
                      {meta.lostReason ? <span className="block">{t("lead.activity.lostReason", { reason: meta.lostReason })}</span> : null}
                    </>
                  );
                } else if (activity.type === "SYSTEM" && meta.event === "report_sent") {
                  text = t("lead.activity.reportSent");
                } else if (activity.type === "SYSTEM" && meta.event === "assessment_failed") {
                  text = t("lead.activity.assessmentFailed");
                } else if (activity.type === "SYSTEM" && meta.event === "created") {
                  text = t("lead.activity.created", { source: t(`sources.${(meta.source ?? lead.source) as typeof lead.source}`) });
                } else {
                  text = <span className="whitespace-pre-line">{activity.body}</span>;
                }
                return (
                  <li key={activity.id} className="border-s-2 border-gray-light ps-4">
                    <p className="text-slate">
                      <time dateTime={activity.occurredAt.toISOString()}>{when}</time> · {who}
                    </p>
                    <div className="mt-1">{text}</div>
                  </li>
                );
              })}
            </ol>
          </Panel>
        </div>

        {canWrite ? (
          <div className="flex flex-col gap-6">
            <Panel title={t("lead.statusTitle")}>
              <LeadStatusForm leadId={lead.id} status={lead.status} lostReason={lead.lostReason} />
            </Panel>
            <Panel title={t("lead.assignTitle")}>
              <LeadAssignmentForm leadId={lead.id} assigneeId={lead.assignedToId} team={team} />
            </Panel>
            <Panel title={t("lead.followUpTitle")}>
              <LeadFollowUpForm leadId={lead.id} date={lead.nextFollowUpAt?.toISOString().slice(0, 10) ?? null} />
            </Panel>
            <Panel title={t("lead.noteTitle")}>
              <LeadNoteForm leadId={lead.id} />
            </Panel>
          </div>
        ) : null}
      </div>
    </div>
  );
}
