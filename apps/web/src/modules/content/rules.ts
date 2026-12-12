import { type MeasuredOutcome, measuredOutcomesSchema } from "./schemas";

export type CaseStudyKind = "CLIENT_PROJECT" | "CONCEPT" | "INTERNAL_DEMO";
export type ContentStatus = "DRAFT" | "PUBLISHED" | "ARCHIVED";

/** Label shown on a case study. Client projects carry none; everything else is always labeled. */
export type CaseStudyLabel = "concept" | "internalDemo";

export function caseStudyLabel(kind: CaseStudyKind): CaseStudyLabel | null {
  switch (kind) {
    case "CLIENT_PROJECT":
      return null;
    case "CONCEPT":
      return "concept";
    case "INTERNAL_DEMO":
      return "internalDemo";
  }
}

interface Publishable {
  status: ContentStatus;
  publishedAt: Date | null;
}

/** Published, with a publication date that is not in the future. */
export function isPublished(item: Publishable, now: Date): boolean {
  return item.status === "PUBLISHED" && item.publishedAt !== null && item.publishedAt.getTime() <= now.getTime();
}

/**
 * A case study may appear on the website only when published and, for a client project,
 * only with the client's recorded permission (docs/DATABASE.md 4.6).
 */
export function isCaseStudyVisible(
  item: Publishable & { kind: CaseStudyKind; clientPermissionAt: Date | null },
  now: Date,
): boolean {
  if (!isPublished(item, now)) return false;
  return item.kind !== "CLIENT_PROJECT" || item.clientPermissionAt !== null;
}

/**
 * Measured outcomes are shown only for client projects and only when every entry is valid
 * (measurement date and source present). Anything else is not shown at all: a concept
 * project has no real results, and a partly valid list could mislead.
 */
export function publishableOutcomes(kind: CaseStudyKind, raw: unknown): MeasuredOutcome[] {
  if (kind !== "CLIENT_PROJECT" || raw === null || raw === undefined) return [];
  const parsed = measuredOutcomesSchema.safeParse(raw);
  return parsed.success ? parsed.data : [];
}

/** Splits plain-text content into paragraphs (separated by one or more blank lines). */
export function toParagraphs(text: string | null | undefined): string[] {
  if (!text) return [];
  return text
    .replace(/\r\n/g, "\n")
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter((paragraph) => paragraph.length > 0);
}
