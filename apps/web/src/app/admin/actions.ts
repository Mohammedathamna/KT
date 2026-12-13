"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { LOCALE_COOKIE, toLocale } from "@/i18n/routing";
import { isAppPath } from "@/lib/app-paths";

/** Switches the admin language (stored like the website's choice) and returns to the same page. */
export async function switchAdminLanguageAction(formData: FormData): Promise<void> {
  const locale = toLocale(String(formData.get("locale") ?? ""));
  const back = String(formData.get("back") ?? "/admin");
  if (locale) {
    (await cookies()).set(LOCALE_COOKIE, locale, { maxAge: 60 * 60 * 24 * 365, sameSite: "lax", path: "/" });
  }
  // Only same-site admin paths: never an open redirect.
  redirect(isAppPath(back) && back.startsWith("/") && !back.startsWith("//") ? back : "/admin");
}
