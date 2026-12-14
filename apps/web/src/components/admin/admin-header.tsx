import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Monogram } from "@/components/layout";
import { signOutAction } from "@/modules/identity";
import { AdminLanguageSwitch } from "./language-switch";

/** Top bar of the admin: navigation, the signed-in team member, language and sign-out. */
export async function AdminHeader({ name, showNav }: { name: string; showNav: boolean }) {
  const t = await getTranslations("admin");
  const auth = await getTranslations("auth");
  return (
    <header className="bg-navy text-white print:hidden">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-2 sm:px-6">
        <Link href="/admin" className="flex min-h-11 items-center gap-2 font-bold">
          <Monogram className="h-7 w-auto" />
          <span>{t("meta.title")}</span>
        </Link>
        {showNav ? (
          <nav aria-label={t("nav.label")}>
            <ul className="flex flex-wrap gap-x-4">
              <li>
                <Link href="/admin" className="inline-flex min-h-11 items-center underline-offset-4 hover:underline">
                  {t("nav.overview")}
                </Link>
              </li>
              <li>
                <Link href="/admin/leads" className="inline-flex min-h-11 items-center underline-offset-4 hover:underline">
                  {t("nav.leads")}
                </Link>
              </li>
              <li>
                <Link href="/admin/assessments" className="inline-flex min-h-11 items-center underline-offset-4 hover:underline">
                  {t("nav.assessments")}
                </Link>
              </li>
              <li>
                <Link href="/admin/reports" className="inline-flex min-h-11 items-center underline-offset-4 hover:underline">
                  {t("nav.reports")}
                </Link>
              </li>
              <li>
                <Link href="/admin/projects" className="inline-flex min-h-11 items-center underline-offset-4 hover:underline">
                  {t("nav.projects")}
                </Link>
              </li>
              <li>
                <Link href="/admin/content" className="inline-flex min-h-11 items-center underline-offset-4 hover:underline">
                  {t("nav.content")}
                </Link>
              </li>
            </ul>
          </nav>
        ) : null}
        <div className="ms-auto flex flex-wrap items-center gap-x-4">
          <span className="text-sm text-gray-light">{t("signedInAs", { name })}</span>
          <AdminLanguageSwitch />
          <form action={signOutAction}>
            <button type="submit" className="min-h-11 px-2 text-sm font-medium text-white underline-offset-4 hover:underline">
              {auth("signOut")}
            </button>
          </form>
        </div>
      </div>
    </header>
  );
}
