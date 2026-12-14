import { z } from "zod";

/**
 * Service page copy (decision 0014): one shape for the database rows, the admin form and the
 * fallback from the message catalogs. Pure: used by the seed, the service pages and the admin.
 */

export const serviceKeys = ["websiteAssessment", "websiteModernization", "technicalExcellence", "continuousOptimization"] as const;
export type ServiceKey = (typeof serviceKeys)[number];

/** Catalog keys of "what it includes", in display order (decision 0010). */
export const catalogIncludesKeys: Record<ServiceKey, readonly [string, string, string, string]> = {
  websiteAssessment: ["measure", "explain", "prioritize", "limits"],
  websiteModernization: ["experience", "design", "build", "bilingual"],
  technicalExcellence: ["performance", "accessibility", "seo", "quality"],
  continuousOptimization: ["monitor", "maintain", "improve", "report"],
};

const line = (max: number) => z.string().trim().min(1).max(max);

export const serviceCopySchema = z.object({
  title: line(120),
  summary: line(300),
  intro: line(1200),
  deliverables: z.tuple([line(160), line(160), line(160)]),
  includes: z.tuple([0, 1, 2, 3].map(() => z.object({ title: line(120), body: line(600) })) as [
    z.ZodObject<{ title: z.ZodString; body: z.ZodString }>,
    z.ZodObject<{ title: z.ZodString; body: z.ZodString }>,
    z.ZodObject<{ title: z.ZodString; body: z.ZodString }>,
    z.ZodObject<{ title: z.ZodString; body: z.ZodString }>,
  ]),
  audience: line(1200),
  seoTitle: z.string().trim().max(70).nullable(),
  seoDescription: z.string().trim().max(170).nullable(),
});
export type ServiceCopy = z.infer<typeof serviceCopySchema>;

interface CatalogEntry {
  summary: string;
  intro: string;
  audience: string;
  deliverables: { one: string; two: string; three: string };
  includes: Record<string, { title: string; body: string }>;
}

/** The catalog text of one service, in the database shape. Null when the catalog is incomplete. */
export function serviceCopyFromCatalog(key: ServiceKey, title: string, entry: unknown): ServiceCopy | null {
  const value = entry as CatalogEntry | undefined;
  if (!value?.includes) return null;
  const [a, b, c, d] = catalogIncludesKeys[key].map((name) => value.includes[name]);
  const parsed = serviceCopySchema.safeParse({
    title,
    summary: value.summary,
    intro: value.intro,
    deliverables: [value.deliverables?.one, value.deliverables?.two, value.deliverables?.three],
    includes: [a, b, c, d],
    audience: value.audience,
    seoTitle: null,
    seoDescription: null,
  });
  return parsed.success ? parsed.data : null;
}

/** A database row in the copy shape, or null when it does not pass (the page then uses the catalog). */
export function serviceCopyFromRow(row: {
  title: string;
  summary: string;
  intro: string;
  deliverables: unknown;
  includes: unknown;
  audience: string;
  seoTitle: string | null;
  seoDescription: string | null;
}): ServiceCopy | null {
  const parsed = serviceCopySchema.safeParse(row);
  return parsed.success ? parsed.data : null;
}
