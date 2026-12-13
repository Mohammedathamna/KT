"use client";

import { usePathname } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { switchAdminLanguageAction } from "@/app/admin/actions";

/** Switches the admin between English and Arabic, staying on the same page. */
export function AdminLanguageSwitch() {
  const t = useTranslations("admin");
  const locale = useLocale();
  const pathname = usePathname();
  const other = locale === "ar" ? "en" : "ar";
  return (
    <form action={switchAdminLanguageAction}>
      <input type="hidden" name="locale" value={other} />
      <input type="hidden" name="back" value={pathname} />
      <button type="submit" lang={other} className="min-h-11 px-2 text-sm font-medium text-white underline-offset-4 hover:underline">
        {t("switchLanguage")}
      </button>
    </form>
  );
}
