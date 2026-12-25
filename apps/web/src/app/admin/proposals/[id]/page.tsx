import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Panel } from "@/components/admin/panel";
import { Alert, ArrowBackIcon, LocalTime, PrintButton } from "@/components/ui";
import {
  amountInputValue,
  getProposal,
  isPastValidity,
  isProposalEditable,
  nextProposalStatuses,
  ProposalDocument,
  ProposalForm,
  ProposalStatusForm,
  readScope,
} from "@/modules/crm";
import { hasPermission, requireAdminPage } from "@/modules/identity";

interface PageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("admin.proposal"))("title") };
}

/**
 * One proposal (decision 0015): status, the draft's form and the document. Printing shows
 * only the document, in the proposal's own language.
 */
export default async function ProposalPage({ params }: PageProps) {
  const actor = await requireAdminPage("crm.read");
  const proposal = await getProposal(actor, (await params).id);
  if (!proposal) notFound();

  const canWrite = hasPermission(actor, "crm.write");
  const t = await getTranslations("admin");
  const scope = readScope(proposal.scope);
  const editable = isProposalEditable(proposal.status);
  const next = nextProposalStatuses(proposal.status);
  const localDay = (value: Date | null) => (value ? <LocalTime iso={value.toISOString()} length="long" dateOnly /> : null);
  const preparedFor = proposal.lead.businessName ?? proposal.lead.contacts[0]?.name ?? null;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-6 print:hidden">
        <Link
          href={`/admin/leads/${proposal.lead.id}`}
          className="inline-flex min-h-11 w-fit items-center gap-2 font-medium text-blue underline-offset-4 hover:underline"
        >
          <ArrowBackIcon />
          {t("proposal.back")}
        </Link>
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <h1 className="text-3xl font-bold">{proposal.title}</h1>
          <p className="font-medium">{t(`proposalStatuses.${proposal.status}`)}</p>
        </div>
        <p className="flex flex-wrap gap-x-4 text-sm text-navy">
          {proposal.createdBy ? <span>{t("proposal.createdBy", { name: proposal.createdBy.name })}</span> : null}
          {proposal.sentAt ? <span>{t.rich("proposal.sentOn", { date: () => localDay(proposal.sentAt) })}</span> : null}
          {proposal.decidedAt ? <span>{t.rich("proposal.decidedOn", { date: () => localDay(proposal.decidedAt) })}</span> : null}
        </p>
        {isPastValidity(proposal.status, proposal.validUntil, new Date()) ? <Alert tone="error">{t("proposal.pastValidity")}</Alert> : null}

        <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
          {canWrite && editable ? (
            <Panel title={t("proposal.editTitle")}>
              <ProposalForm
                leadId={proposal.lead.id}
                proposalId={proposal.id}
                defaults={{
                  title: proposal.title,
                  locale: proposal.locale,
                  summary: scope.summary,
                  items: scope.items.join("\n"),
                  notes: scope.notes ?? "",
                  amount: amountInputValue(proposal.amountMinor, proposal.currency),
                  currency: proposal.currency,
                  validUntil: proposal.validUntil.toISOString().slice(0, 10),
                }}
              />
            </Panel>
          ) : (
            <Panel title={t("proposal.printTitle")}>
              {editable ? null : <p className="text-sm">{t("proposal.lockedNote")}</p>}
              <p className="text-sm">{t("proposal.printHint")}</p>
              <PrintButton label={t("proposal.print")} />
            </Panel>
          )}
          <Panel title={t("proposal.statusTitle")}>
            {canWrite && next.length > 0 ? (
              <ProposalStatusForm proposalId={proposal.id} leadId={proposal.lead.id} next={next} />
            ) : (
              <p className="text-sm text-slate">{t("proposal.noStatusChange")}</p>
            )}
            {canWrite && editable ? (
              <>
                <p className="text-sm">{t("proposal.printHint")}</p>
                <PrintButton label={t("proposal.print")} />
              </>
            ) : null}
          </Panel>
        </div>
        <h2 className="text-2xl font-bold">{t("proposal.documentTitle")}</h2>
      </div>

      <ProposalDocument
        proposal={{
          title: proposal.title,
          locale: proposal.locale,
          scope: proposal.scope,
          amountMinor: proposal.amountMinor,
          currency: proposal.currency,
          validUntil: proposal.validUntil,
          sentAt: proposal.sentAt,
          createdAt: proposal.createdAt,
          preparedFor,
        }}
      />
    </div>
  );
}
