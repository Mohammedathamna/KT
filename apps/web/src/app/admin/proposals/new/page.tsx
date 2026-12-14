import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { ArrowBackIcon } from "@/components/ui";
import { defaultValidUntil, getLeadForNewProposal, ProposalForm } from "@/modules/crm";
import { requireAdminPage } from "@/modules/identity";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("admin.proposal"))("newTitle") };
}

interface PageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

/** A new proposal for a lead (decision 0015). It starts as a draft in the lead's language, valid for 30 days. */
export default async function NewProposalPage({ searchParams }: PageProps) {
  const actor = await requireAdminPage("crm.write");
  const leadParam = (await searchParams).lead;
  const lead = await getLeadForNewProposal(actor, typeof leadParam === "string" ? leadParam : "");
  if (!lead) notFound();

  const t = await getTranslations("admin");
  const name = lead.businessName ?? lead.contacts[0]?.name ?? t("lead.notGiven");
  const validUntil = defaultValidUntil(new Date());

  return (
    <div className="flex flex-col gap-6">
      <Link href={`/admin/leads/${lead.id}`} className="inline-flex min-h-11 w-fit items-center gap-2 font-medium text-blue underline-offset-4 hover:underline">
        <ArrowBackIcon />
        {t("proposal.back")}
      </Link>
      <div>
        <h1 className="text-3xl font-bold">{t("proposal.newTitle")}</h1>
        <p className="text-navy">{t("proposal.for", { name })}</p>
      </div>
      <div className="rounded-xl bg-white p-5">
        <ProposalForm
          leadId={lead.id}
          defaults={{ title: "", locale: lead.locale, summary: "", items: "", notes: "", amount: "", currency: "USD", validUntil }}
        />
      </div>
    </div>
  );
}
