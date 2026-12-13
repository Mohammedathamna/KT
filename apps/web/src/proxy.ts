import createMiddleware from "next-intl/middleware";
import { type NextRequest, NextResponse } from "next/server";
import { routing } from "./i18n/routing";
import { isAppPath } from "./lib/app-paths";
import { buildContentSecurityPolicy, CSP_NONCE_HEADER, createNonce } from "./lib/csp";

const handleLocale = createMiddleware(routing);

/**
 * Runs before every page request (Next.js 16 "proxy", formerly middleware):
 * 1. Content-Security-Policy with a fresh nonce (docs/SECURITY.md section 10). The policy is
 *    also set on the request so Next.js can find the nonce and add it to its scripts.
 * 2. Locale routing: redirects "/" and unprefixed paths to /en or /ar, remembers a manual choice.
 *    /login and /admin stay outside the language paths (decision 0011) and are never indexed.
 */
export default function proxy(request: NextRequest) {
  const nonce = createNonce();
  const policy = buildContentSecurityPolicy({
    nonce,
    isDevelopment: process.env.NODE_ENV === "development",
    upgradeInsecureRequests: (process.env.APP_ENV ?? "local") !== "local",
  });

  // next-intl copies the request headers into the response it returns (NextResponse.next/rewrite).
  request.headers.set(CSP_NONCE_HEADER, nonce);
  request.headers.set("Content-Security-Policy", policy);

  const appPath = isAppPath(request.nextUrl.pathname);
  const response = appPath ? NextResponse.next({ request: { headers: request.headers } }) : handleLocale(request);
  response.headers.set("Content-Security-Policy", policy);
  if (appPath) response.headers.set("X-Robots-Tag", "noindex, nofollow");
  return response;
}

export const config = {
  matcher: [
    {
      // Everything except API routes, Next.js internals and files with an extension (e.g. sitemap.xml).
      source: "/((?!api|_next|_vercel|.*\\..*).*)",
      // Link prefetches carry no page HTML that needs a nonce.
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
