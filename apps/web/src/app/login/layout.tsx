import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { connection } from "next/server";
import type { ReactNode } from "react";
import { AppDocument } from "@/components/app-document";
import { toLocale } from "@/i18n/routing";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth.meta");
  return { title: `${t("title")} | Keep Track`, robots: { index: false, follow: false } };
}

/** Root layout of the sign-in pages (outside the language paths, decision 0011). */
export default async function LoginLayout({ children }: { children: ReactNode }) {
  await connection();
  const locale = toLocale(await getLocale()) ?? "en";
  return (
    <AppDocument locale={locale} className="bg-gray-light">
      {children}
    </AppDocument>
  );
}
