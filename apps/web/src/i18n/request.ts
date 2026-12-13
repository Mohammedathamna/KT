import { hasLocale } from "next-intl";
import { getRequestConfig } from "next-intl/server";
import { cookies } from "next/headers";
import { LOCALE_COOKIE, routing } from "./routing";

/**
 * Loads the messages for the current request's locale.
 * - Public pages: the /en or /ar segment.
 * - /login and /admin (outside the language paths, decision 0011): the language last chosen
 *   on the website or in the admin (NEXT_LOCALE cookie), else English.
 */
export default getRequestConfig(async ({ requestLocale }) => {
  const requested = (await requestLocale) ?? (await cookies()).get(LOCALE_COOKIE)?.value;
  const locale = hasLocale(routing.locales, requested) ? requested : routing.defaultLocale;

  return {
    locale,
    messages: (await import(`../../messages/${locale}.json`)).default,
  };
});
