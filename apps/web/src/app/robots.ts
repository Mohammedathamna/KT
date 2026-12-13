import type { MetadataRoute } from "next";
import { getServerEnv } from "@/lib/env";
import { isIndexable } from "@/lib/seo";

// APP_ENV and SITE_URL are only known at runtime (the same build runs on staging and production).
export const dynamic = "force-dynamic";

/** robots.txt: production is open to search engines; local and staging are closed. */
export default function robots(): MetadataRoute.Robots {
  if (!isIndexable()) {
    return { rules: { userAgent: "*", disallow: "/" } };
  }
  return {
    // /admin and /login also send X-Robots-Tag: noindex (src/proxy.ts).
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/admin", "/login"] },
    sitemap: `${getServerEnv().SITE_URL}/sitemap.xml`,
  };
}
