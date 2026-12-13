import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { getAdminSession, TwoFactorSetup } from "@/modules/identity";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("auth.setup.meta"))("title") };
}

/** Mandatory two-factor setup for a team member who has not set it up yet. */
export default async function TwoFactorSetupPage() {
  const { access } = await getAdminSession();
  if (access === "signed-out") redirect("/login");
  if (access === "allowed") redirect("/admin");
  if (access !== "needs-two-factor") redirect("/login?error=no-access");

  const t = await getTranslations("auth.setup");
  return (
    <div className="mx-auto flex max-w-xl flex-col gap-6 rounded-2xl border border-gray-light bg-white p-6 sm:p-8">
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-bold">{t("title")}</h1>
        <p className="text-slate">{t("intro")}</p>
      </div>
      <TwoFactorSetup />
    </div>
  );
}
