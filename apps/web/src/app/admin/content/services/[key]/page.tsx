import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { getServiceCopy, getServiceForEdit, ServiceForm, serviceValues } from "@/modules/content";
import { requireAdminPage } from "@/modules/identity";
import { ContentEditFrame } from "../../edit-layout";

interface PageProps {
  params: Promise<{ key: string }>;
}

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("admin.content"))("editService") };
}

/** One service page's copy in both languages (decision 0014). */
export default async function EditServicePage({ params }: PageProps) {
  const actor = await requireAdminPage("content.write");
  const { key } = await params;
  const service = await getServiceForEdit(actor, key);
  if (!service) notFound();
  // The stored copy, or the catalog text for a language that has no row yet.
  const serviceKey = service.key as Parameters<typeof getServiceCopy>[1];
  const [en, ar] = await Promise.all([getServiceCopy("en", serviceKey), getServiceCopy("ar", serviceKey)]);
  const t = await getTranslations("admin.content");
  return (
    <ContentEditFrame back={t("back")} title={`${t("editService")}: ${en.title}`} note={t("serviceNote")}>
      <ServiceForm serviceKey={service.key} initial={serviceValues({ en, ar })} />
    </ContentEditFrame>
  );
}
