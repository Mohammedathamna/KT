import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { InsightForm, getInsightForEdit, insightValues } from "@/modules/content";
import { requireAdminPage } from "@/modules/identity";
import { ContentEditFrame } from "../../edit-layout";

interface PageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("admin.content"))("editInsight") };
}

export default async function EditContentPage({ params }: PageProps) {
  const actor = await requireAdminPage("content.write");
  const item = await getInsightForEdit(actor, (await params).id);
  if (!item) notFound();
  const t = await getTranslations("admin.content");
  return (
    <ContentEditFrame back={t("back")} title={t("editInsight")}>
      <InsightForm id={item.id} initial={insightValues(item)} />
    </ContentEditFrame>
  );
}
