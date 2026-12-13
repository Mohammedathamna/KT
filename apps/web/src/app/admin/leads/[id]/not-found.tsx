import Link from "next/link";
import { getTranslations } from "next-intl/server";

export default async function LeadNotFound() {
  const t = await getTranslations("admin.lead");
  return (
    <div className="flex flex-col gap-4 rounded-xl bg-white p-6">
      <h1 className="text-2xl font-bold">{t("notFound")}</h1>
      <Link href="/admin/leads" className="w-fit font-medium text-blue underline underline-offset-4">
        {t("back")}
      </Link>
    </div>
  );
}
