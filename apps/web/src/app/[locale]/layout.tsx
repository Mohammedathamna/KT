import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { Footer, Header } from "@/components/layout";
import { SkipLink } from "@/components/ui";
import { resolveRouteLocale } from "@/i18n/locale";
import { localeDirection, routing, toLocale } from "@/i18n/routing";
import { cn } from "@/lib/cn";
import { inter, plexArabic } from "../fonts";

interface LocaleLayoutProps {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: Omit<LocaleLayoutProps, "children">): Promise<Metadata> {
  const locale = toLocale((await params).locale);
  if (!locale) return {};
  const t = await getTranslations({ locale, namespace: "metadata" });

  return {
    title: { template: t("titleTemplate"), default: t("defaultTitle") },
    description: t("description"),
    // Not indexed until launch (SEO, hreflang and sitemap come in milestone M2).
    robots: { index: false, follow: false },
  };
}

/** Root layout per locale: sets lang and dir, loads the locale's font and messages. */
export default async function LocaleLayout({ children, params }: LocaleLayoutProps) {
  const locale = await resolveRouteLocale(params);
  const t = await getTranslations("common");

  return (
    <html lang={locale} dir={localeDirection[locale]} className={cn(inter.variable, plexArabic.variable)}>
      <body className={cn("flex min-h-screen flex-col bg-white text-navy antialiased", locale === "ar" ? "font-ar" : "font-en")}>
        <NextIntlClientProvider>
          <SkipLink label={t("skipToContent")} />
          <Header />
          <main id="main" tabIndex={-1} className="flex-1">
            {children}
          </main>
          <Footer />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
