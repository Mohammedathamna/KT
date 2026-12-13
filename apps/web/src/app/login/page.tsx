import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { AuthCard } from "@/components/admin/auth-card";
import { getAdminSession, SignInForm } from "@/modules/identity";

interface PageProps {
  searchParams: Promise<{ error?: string | string[] }>;
}

/** Admin sign-in, step 1: email and password. */
export default async function LoginPage({ searchParams }: PageProps) {
  const { access } = await getAdminSession();
  if (access === "allowed") redirect("/admin");
  if (access === "needs-two-factor") redirect("/admin/two-factor-setup");

  const t = await getTranslations("auth");
  const error = (await searchParams).error === "no-access" ? "no-access" : undefined;
  return (
    <AuthCard title={t("title")} intro={t("intro")}>
      <SignInForm initialError={error} />
    </AuthCard>
  );
}
