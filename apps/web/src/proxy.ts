import createMiddleware from "next-intl/middleware";
import { routing } from "./i18n/routing";

/**
 * Locale routing (Next.js 16 "proxy", formerly middleware).
 * Redirects "/" and unprefixed paths to /en or /ar and remembers a manual choice.
 */
export default createMiddleware(routing);

export const config = {
  // Everything except API routes, Next.js internals and files with an extension (e.g. favicon.ico).
  matcher: "/((?!api|_next|_vercel|.*\..*).*)",
};
