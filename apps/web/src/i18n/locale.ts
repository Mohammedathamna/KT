import { notFound } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import { toLocale, type Locale } from "./routing";

/**
 * For pages and layouts under app/[locale]: validates the locale route parameter
 * (404 when unsupported) and enables static rendering for it.
 */
export async function resolveRouteLocale(params: Promise<{ locale: string }>): Promise<Locale> {
  const locale = toLocale((await params).locale);
  if (!locale) notFound();
  setRequestLocale(locale);
  return locale;
}
