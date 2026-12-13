import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { inter, plexArabic } from "@/app/fonts";
import { localeDirection, type Locale } from "@/i18n/routing";
import { cn } from "@/lib/cn";

/** <html> and <body> with the language, direction and fonts: shared by every root layout. */
export function AppDocument({ locale, className, children }: { locale: Locale; className?: string; children: ReactNode }) {
  return (
    <html lang={locale} dir={localeDirection[locale]} className={cn(inter.variable, plexArabic.variable)}>
      <body className={cn("flex min-h-screen flex-col text-navy antialiased", locale === "ar" ? "font-ar" : "font-en", className)}>
        <NextIntlClientProvider>{children}</NextIntlClientProvider>
      </body>
    </html>
  );
}
