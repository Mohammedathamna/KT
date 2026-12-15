/**
 * Navigation targets (docs/product/UX_UI_PRODUCT_SPECIFICATION.md sections 4 and 8).
 * Paths are locale-free; the locale-aware Link adds /en or /ar.
 */
export const mainNav = [
  { key: "services", href: "/services" },
  { key: "solutions", href: "/solutions" },
  { key: "work", href: "/work" },
  { key: "about", href: "/about" },
  { key: "insights", href: "/insights" },
] as const;

export type MainNavKey = (typeof mainNav)[number]["key"];

export const serviceLinks = [
  { key: "websiteAssessment", href: "/services/website-assessment" },
  { key: "websiteModernization", href: "/services/website-modernization" },
  { key: "technicalExcellence", href: "/services/technical-excellence" },
  { key: "continuousOptimization", href: "/services/continuous-optimization" },
] as const;

export const solutionLinks = [
  { key: "ecommerce", href: "/solutions/ecommerce" },
  { key: "serviceBusinesses", href: "/solutions/service-businesses" },
] as const;

/** Legal pages (UX specification section 4). No cookie policy: the website sets no non-essential cookies. */
export const legalLinks = [
  { key: "privacy", href: "/privacy" },
  { key: "terms", href: "/terms" },
  { key: "scanner", href: "/scanner" },
] as const;

/**
 * Fixed public pages, the same in every language (sitemap.xml). Case studies and insights
 * come from the content module. /assessment joins in milestone M4.
 */
export const staticPublicPaths: readonly string[] = [
  "/",
  "/services",
  ...serviceLinks.map((link) => link.href),
  "/solutions",
  ...solutionLinks.map((link) => link.href),
  "/work",
  "/about",
  "/insights",
  "/contact",
  "/assessment",
  ...legalLinks.map((link) => link.href),
];

/** Primary conversion: the website assessment request. */
export const assessmentHref = "/assessment";

/** True when `pathname` is `href` or a page below it. */
export function isActivePath(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** The service whose page is /services/<slug>, if any. */
export function findServiceBySlug(slug: string) {
  return serviceLinks.find((link) => link.href === `/services/${slug}`);
}

/** The solution whose page is /solutions/<slug>, if any. */
export function findSolutionBySlug(slug: string) {
  return solutionLinks.find((link) => link.href === `/solutions/${slug}`);
}
