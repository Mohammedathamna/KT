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

/** Primary conversion: the website assessment request. */
export const assessmentHref = "/assessment";

/** True when `pathname` is `href` or a page below it. */
export function isActivePath(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}
