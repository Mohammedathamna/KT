import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { CaseStudyForm } from "@/modules/content";
import { requireAdminPage } from "@/modules/identity";
import { ContentEditFrame } from "../../edit-layout";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("admin.content"))("newCaseStudy") };
}

export default async function NewContentPage() {
  await requireAdminPage("content.write");
  const t = await getTranslations("admin.content");
  return (
    <ContentEditFrame back={t("back")} title={t("newCaseStudy")}>
      <CaseStudyForm id={null} initial={{}} />
    </ContentEditFrame>
  );
}
