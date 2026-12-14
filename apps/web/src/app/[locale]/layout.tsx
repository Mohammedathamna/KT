import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { connection } from "next/server";
import type { ReactNode } from "react";
import { AppDocument } from "@/components/app-document";
import { Footer, Header } from "@/components/layout";
import { SkipLink } from "@/components/ui";
import { resolveRouteLocale } from "@/i18n/locale";
import { toLocale } from "@/i18n/routing";
import { getServerEnv } from "@/lib/env";
import { isIndexable } from "@/lib/seo";

interface LocaleLayoutProps {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}

export async function generateMetadata({ params }: Omit<LocaleLayoutProps, "children">): Promise<Metadata> {
  const locale = toLocale((await params).locale);
  if (!locale) return {};
  const t = await getTranslations({ locale, namespace: "metadata" });

  return {
    metadataBase: new URL(getServerEnv().SITE_URL),
    title: { template: t("titleTemplate"), default: t("defaultTitle") },
    description: t("description"),
    // Only production is indexed; local and staging never are (robots.txt agrees).
    robots: isIndexable() ? { index: true, follow: true } : { index: false, follow: false },
  };
}

/**
 * Root layout per locale: sets lang and dir, loads the locale's font and messages.
 * Every page is rendered per request: the Content-Security-Policy nonce (src/proxy.ts) can
 * only be added to scripts at request time, and the environment (SITE_URL, APP_ENV) is read
 * at runtime so one build serves staging and production (decision 0010).
 */
export default async function LocaleLayout({ children, params }: LocaleLayoutProps) {
  await connection();
  const locale = await resolveRouteLocale(params);
  const t = await getTranslations("common");

  return (
    <AppDocument locale={locale} className="bg-white">
      <SkipLink label={t("skipToContent")} />
      {/* The site header and footer are left out of printed pages (report PDF, decision 0013). */}
      <div className="print:hidden">
        <Header />
      </div>
      <main id="main" tabIndex={-1} className="flex-1">
        {children}
      </main>
      <div className="print:hidden">
        <Footer />
      </div>
    </AppDocument>
  );
}
