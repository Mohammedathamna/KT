import { defineRouting } from "next-intl/routing";

/**
 * Locales and URL rules (docs/ARCHITECTURE.md section 9, decision 0005).
 * - Every public route is prefixed: /en/... or /ar/...
 * - English is the default. "/" redirects to /ar only when the browser prefers Arabic.
 * - A manual language choice is stored in a cookie for one year and wins over the browser.
 */
/** Remembers the chosen language (website and admin). */
export const LOCALE_COOKIE = "NEXT_LOCALE";

export const routing = defineRouting({
  locales: ["en", "ar"],
  defaultLocale: "en",
  localePrefix: "always",
  localeCookie: {
    name: LOCALE_COOKIE,
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
  },
});

export type Locale = (typeof routing.locales)[number];

/** Text direction for each locale. */
export const localeDirection: Record<Locale, "ltr" | "rtl"> = {
  en: "ltr",
  ar: "rtl",
};

/** Narrows a route parameter to a supported locale, or returns undefined. */
export function toLocale(value: string): Locale | undefined {
  return (routing.locales as readonly string[]).includes(value) ? (value as Locale) : undefined;
}
