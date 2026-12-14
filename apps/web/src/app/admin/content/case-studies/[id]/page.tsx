import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { CaseStudyForm, getCaseStudyForEdit, caseStudyValues } from "@/modules/content";
import { requireAdminPage } from "@/modules/identity";
import { ContentEditFrame } from "../../edit-layout";

interface PageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("admin.content"))("editCaseStudy") };
}

export default async function EditContentPage({ params }: PageProps) {
  const actor = await requireAdminPage("content.write");
  const item = await getCaseStudyForEdit(actor, (await params).id);
  if (!item) notFound();
  const t = await getTranslations("admin.content");
  return (
    <ContentEditFrame back={t("back")} title={t("editCaseStudy")}>
      <CaseStudyForm id={item.id} initial={caseStudyValues(item)} />
    </ContentEditFrame>
  );
}
