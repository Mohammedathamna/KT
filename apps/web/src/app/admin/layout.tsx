import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { connection } from "next/server";
import type { ReactNode } from "react";
import { AdminHeader } from "@/components/admin/admin-header";
import { AppDocument } from "@/components/app-document";
import { SkipLink } from "@/components/ui";
import { toLocale } from "@/i18n/routing";
import { getAdminSession } from "@/modules/identity";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin.meta");
  return {
    title: { template: `%s | ${t("title")} | Keep Track`, default: `${t("title")} | Keep Track` },
    robots: { index: false, follow: false },
  };
}

/**
 * Root layout of the admin (decision 0011). Every page also checks access itself
 * (requireAdminPage): a layout alone is not an authorization boundary in Next.js.
 */
export default async function AdminLayout({ children }: { children: ReactNode }) {
  await connection();
  const locale = toLocale(await getLocale()) ?? "en";
  const { access, actor } = await getAdminSession();
  const common = await getTranslations("common");

  return (
    <AppDocument locale={locale} className="bg-gray-light">
      <SkipLink label={common("skipToContent")} />
      {actor ? <AdminHeader name={actor.name} showNav={access === "allowed"} /> : null}
      <main id="main" tabIndex={-1} className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6">
        {children}
      </main>
    </AppDocument>
  );
}
