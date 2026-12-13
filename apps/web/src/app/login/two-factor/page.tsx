import { getTranslations } from "next-intl/server";
import { AuthCard } from "@/components/admin/auth-card";
import { TwoFactorForm } from "@/modules/identity";

/** Admin sign-in, step 2: the authenticator code (Better Auth keeps the pending sign-in in a signed cookie). */
export default async function TwoFactorPage() {
  const t = await getTranslations("auth.twoFactor");
  return (
    <AuthCard title={t("title")} intro={t("intro")}>
      <TwoFactorForm />
    </AuthCard>
  );
}
