import type { Metadata } from "next";
import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { Detail, Panel } from "@/components/admin/panel";
import { ArrowBackIcon } from "@/components/ui";
import { getLeadAssessments } from "@/modules/assessments";
import {
  amountMajor,
  canConvertLead,
  ConvertLeadForm,
  getLeadDetail,
  LeadAssignmentForm,
  LeadFollowUpForm,
  LeadNoteForm,
  LeadStatusForm,
  type ProposalStatus,
} from "@/modules/crm";
import { hasPermission, listTeamMembers, requireAdminPage } from "@/modules/identity";
import { getOrganizationProjects, StartProjectForm } from "@/modules/projects";

interface PageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("admin.leads"))("title") };
}

/**
 * One lead: contact, details, message, proposals, customer and projects (decision 0015),
 * status, assignment, follow-up, notes and history.
 */
export default async function LeadPage({ params }: PageProps) {
  const actor = await requireAdminPage("crm.read");
  const lead = await getLeadDetail(actor, (await params).id);
  if (!lead) notFound();

  const canWrite = hasPermission(actor, "crm.write");
  const canStartProject = hasPermission(actor, "projects.write");
  const team = canWrite || canStartProject ? await listTeamMembers(actor) : [];
  const organization = lead.organization;
  const customerWork = organization && hasPermission(actor, "projects.read") ? await getOrganizationProjects(actor, organization.id) : null;
  const assessments = hasPermission(actor, "assessments.read") ? await getLeadAssessments(actor, lead.id) : null;
  const t = await getTranslations("admin");
  const format = await getFormatter();
  const primary = lead.contacts[0];
  const notGiven = <span className="text-slate">{t("lead.notGiven")}</span>;
  const linkClasses = "font-medium text-blue underline underline-offset-4";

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

          <Panel title={t("lead.proposalsTitle")}>
            {lead.proposals.length === 0 ? <p className="text-sm text-slate">{t("lead.noProposals")}</p> : null}
            {lead.proposals.length > 0 ? (
              <ul className="flex flex-col gap-2 text-sm">
                {lead.proposals.map((proposal) => (
                  <li key={proposal.id} className="flex flex-wrap justify-between gap-2">
                    <Link href={`/admin/proposals/${proposal.id}`} className={linkClasses}>
                      {proposal.title}
                    </Link>
                    <span className="flex flex-wrap gap-x-3">
                      <span>{t(`proposalStatuses.${proposal.status}`)}</span>
                      <span className="font-semibold tabular-nums">
                        {format.number(amountMajor(proposal.amountMinor, proposal.currency), { style: "currency", currency: proposal.currency })}
                      </span>
                      <span className="text-slate">
                        {t("lead.validUntil", { date: format.dateTime(proposal.validUntil, { dateStyle: "medium", timeZone: "UTC" }) })}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            ) : null}
            {canWrite ? (
              <Link href={`/admin/proposals/new?lead=${lead.id}`} className={`${linkClasses} w-fit`}>
                {t("lead.newProposal")}
              </Link>
            ) : null}
          </Panel>

          <Panel title={t("lead.customerTitle")}>
            {organization ? (
              <>
                <p className="text-sm">{t("lead.convertedTo", { name: organization.name })}</p>
                {customerWork ? (
                  <div className="flex flex-col gap-3">
                    <h3 className="font-bold">{t("lead.projectsTitle")}</h3>
                    {customerWork.projects.length === 0 ? <p className="text-sm text-slate">{t("lead.noProjects")}</p> : null}
                    {customerWork.projects.length > 0 ? (
                      <ul className="flex flex-col gap-1 text-sm">
                        {customerWork.projects.map((project) => (
                          <li key={project.id} className="flex flex-wrap justify-between gap-2">
                            <Link href={`/admin/projects/${project.id}`} className={linkClasses}>
                              {project.name}
                            </Link>
                            <span>{t(`projectStatuses.${project.status}`)}</span>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                    {canStartProject ? (
                      <>
                        <h3 className="font-bold">{t("lead.startProject")}</h3>
                        <StartProjectForm organizationId={organization.id} leadId={lead.id} proposals={customerWork.proposals} team={team} />
                      </>
                    ) : null}
                  </div>
                ) : null}
              </>
            ) : canWrite && canConvertLead(lead.status, false) ? (
              <ConvertLeadForm
                leadId={lead.id}
                defaults={{
                  name: lead.businessName ?? primary?.name ?? "",
                  country: lead.country && /^[A-Za-z]{2}$/.test(lead.country) ? lead.country.toUpperCase() : "",
                  defaultLocale: lead.locale,
                }}
              />
            ) : (
              <p className="text-sm text-slate">{t("lead.convertHint")}</p>
            )}
          </Panel>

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
                } else if (activity.type === "SYSTEM" && meta.event === "converted") {
                  text = t("lead.activity.converted", { name: meta.name ?? "" });
                } else if (activity.type === "SYSTEM" && meta.event === "proposal_status" && meta.status) {
                  text = t("lead.activity.proposalStatus", { title: meta.title ?? "", status: t(`proposalStatuses.${meta.status as ProposalStatus}`) });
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
