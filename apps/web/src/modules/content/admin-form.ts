import { z } from "zod";
import { slugSchema } from "./schemas";
import { serviceCopySchema, type ServiceCopy } from "./service-copy";

/**
 * Reading the admin's content forms (decision 0014). Pure: the form's values in, validated
 * data or field errors out. Field names: `en.title`, `ar.slug`, `outcomes.0.metric`...
 * A language left completely empty has no translation; a started language must be complete.
 */

export const contentLocales = ["en", "ar"] as const;
type Locale = (typeof contentLocales)[number];
type Values = Record<string, unknown>;

export type FieldErrors = Record<string, string>;
export type FormResult<T> = { ok: true; data: T } | { ok: false; errors: FieldErrors };

const str = (values: Values, name: string) => {
  const value = values[name];
  return typeof value === "string" ? value.replace(/\r\n/g, "\n").trim() : "";
};
const optional = (values: Values, name: string) => str(values, name) || null;

const statuses = ["DRAFT", "PUBLISHED", "ARCHIVED"] as const;
const kinds = ["CLIENT_PROJECT", "CONCEPT", "INTERNAL_DEMO"] as const;

/** Text limits per field (characters). */
const limits: Record<string, number> = {
  slug: 120,
  title: 160,
  projectType: 120,
  summary: 400,
  challenge: 2000,
  solution: 2000,
  body: 20000,
  seoTitle: 70,
  seoDescription: 170,
};

function readTranslations<T extends string>(values: Values, required: readonly T[], optionalFields: readonly string[], errors: FieldErrors) {
  const translations: Partial<Record<Locale, Record<string, string | null>>> = {};
  for (const locale of contentLocales) {
    const fields = [...required, ...optionalFields];
    const entry = Object.fromEntries(fields.map((field) => [field, str(values, `${locale}.${field}`)]));
    if (fields.every((field) => !entry[field])) continue; // Language not used.
    for (const field of fields) {
      const name = `${locale}.${field}`;
      const value = entry[field] ?? "";
      if ((required as readonly string[]).includes(field) && !value) errors[name] = "required";
      else if (value.length > (limits[field] ?? 2000)) errors[name] = "tooLong";
    }
    if (entry.slug && !slugSchema.safeParse(entry.slug).success) errors[`${locale}.slug`] = "slug";
    translations[locale] = Object.fromEntries(fields.map((field) => [field, entry[field] || null]));
  }
  if (Object.keys(translations).length === 0) errors.form = "noLanguage";
  return translations;
}

function readPublication(values: Values, errors: FieldErrors, now: Date) {
  const status = z.enum(statuses).safeParse(str(values, "status"));
  if (!status.success) errors.status = "required";
  const date = str(values, "publishedAt");
  const parsed = date ? z.iso.date().safeParse(date) : null;
  if (parsed && !parsed.success) errors.publishedAt = "date";
  const publishedAt = parsed?.success ? new Date(`${parsed.data}T00:00:00Z`) : null;
  // Publishing without a date publishes now; a date in the future schedules it.
  return { status: status.success ? status.data : "DRAFT", publishedAt: status.data === "PUBLISHED" ? (publishedAt ?? now) : publishedAt };
}

export interface CaseStudyTranslationInput {
  slug: string;
  title: string;
  projectType: string;
  summary: string;
  challenge: string;
  solution: string;
  body: string | null;
  seoTitle: string | null;
  seoDescription: string | null;
}

export interface CaseStudyInput {
  kind: (typeof kinds)[number];
  status: (typeof statuses)[number];
  publishedAt: Date | null;
  clientPermissionAt: Date | null;
  sortOrder: number;
  measuredOutcomes: { metric: string; value: string; measuredAt: string; source: string }[];
  translations: Partial<Record<Locale, CaseStudyTranslationInput>>;
}

export const MAX_OUTCOMES = 3;

export function readCaseStudyForm(values: Values, now: Date): FormResult<CaseStudyInput> {
  const errors: FieldErrors = {};
  const kind = z.enum(kinds).safeParse(str(values, "kind"));
  if (!kind.success) errors.kind = "required";
  const { status, publishedAt } = readPublication(values, errors, now);

  const permission = str(values, "clientPermissionAt");
  const permissionDate = permission ? z.iso.date().safeParse(permission) : null;
  if (permissionDate && !permissionDate.success) errors.clientPermissionAt = "date";
  const clientPermissionAt = permissionDate?.success ? new Date(`${permissionDate.data}T00:00:00Z`) : null;
  if (kind.data === "CLIENT_PROJECT" && status === "PUBLISHED" && !clientPermissionAt) errors.clientPermissionAt = "permissionRequired";

  const sortOrder = z.coerce.number().int().min(-1000).max(1000).safeParse(str(values, "sortOrder") || "0");
  if (!sortOrder.success) errors.sortOrder = "number";

  const measuredOutcomes: CaseStudyInput["measuredOutcomes"] = [];
  for (let index = 0; index < MAX_OUTCOMES; index += 1) {
    const row = { metric: str(values, `outcomes.${index}.metric`), value: str(values, `outcomes.${index}.value`), measuredAt: str(values, `outcomes.${index}.measuredAt`), source: str(values, `outcomes.${index}.source`) };
    if (!row.metric && !row.value && !row.measuredAt && !row.source) continue;
    if (kind.data !== "CLIENT_PROJECT") {
      errors[`outcomes.${index}.metric`] = "outcomesClientOnly";
      continue;
    }
    for (const field of ["metric", "value", "source"] as const) {
      if (!row[field]) errors[`outcomes.${index}.${field}`] = "required";
      else if (row[field].length > 160) errors[`outcomes.${index}.${field}`] = "tooLong";
    }
    if (!z.iso.date().safeParse(row.measuredAt).success) errors[`outcomes.${index}.measuredAt`] = "date";
    measuredOutcomes.push(row);
  }

  const translations = readTranslations(values, ["slug", "title", "projectType", "summary", "challenge", "solution"], ["body", "seoTitle", "seoDescription"], errors);
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return {
    ok: true,
    data: {
      kind: kind.data!,
      status,
      publishedAt,
      clientPermissionAt,
      sortOrder: sortOrder.data!,
      measuredOutcomes,
      // Required fields were checked above: every language present is complete.
      translations: translations as unknown as CaseStudyInput["translations"],
    },
  };
}

export interface InsightTranslationInput {
  slug: string;
  title: string;
  summary: string;
  body: string;
  seoTitle: string | null;
  seoDescription: string | null;
}

export interface InsightInput {
  status: (typeof statuses)[number];
  publishedAt: Date | null;
  translations: Partial<Record<Locale, InsightTranslationInput>>;
}

export function readInsightForm(values: Values, now: Date): FormResult<InsightInput> {
  const errors: FieldErrors = {};
  const { status, publishedAt } = readPublication(values, errors, now);
  const translations = readTranslations(values, ["slug", "title", "summary", "body"], ["seoTitle", "seoDescription"], errors);
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, data: { status, publishedAt, translations: translations as unknown as InsightInput["translations"] } };
}

/** Both languages of a service page are required: the page exists in both (decision 0008). */
export function readServiceForm(values: Values): FormResult<Record<Locale, ServiceCopy>> {
  const errors: FieldErrors = {};
  const result: Partial<Record<Locale, ServiceCopy>> = {};
  for (const locale of contentLocales) {
    const field = (name: string) => `${locale}.${name}`;
    const candidate = {
      title: str(values, field("title")),
      summary: str(values, field("summary")),
      intro: str(values, field("intro")),
      deliverables: [0, 1, 2].map((index) => str(values, field(`deliverables.${index}`))),
      includes: [0, 1, 2, 3].map((index) => ({ title: str(values, field(`includes.${index}.title`)), body: str(values, field(`includes.${index}.body`)) })),
      audience: str(values, field("audience")),
      seoTitle: optional(values, field("seoTitle")),
      seoDescription: optional(values, field("seoDescription")),
    };
    const parsed = serviceCopySchema.safeParse(candidate);
    if (parsed.success) result[locale] = parsed.data;
    else for (const issue of parsed.error.issues) errors[field(issue.path.join("."))] = issue.code === "too_big" ? "tooLong" : "required";
  }
  return Object.keys(errors).length > 0 ? { ok: false, errors } : { ok: true, data: result as Record<Locale, ServiceCopy> };
}

// Stored items to form values (edit pages) --------------------------------------

const day = (date: Date | null | undefined) => (date ? date.toISOString().slice(0, 10) : "");

type TranslationRow = { locale: string } & Record<string, unknown>;

function translationValues(rows: TranslationRow[], fields: readonly string[]): Record<string, string> {
  return Object.fromEntries(
    rows.flatMap((row) => fields.map((field) => [`${row.locale}.${field}`, typeof row[field] === "string" ? (row[field] as string) : ""])),
  );
}

export function caseStudyValues(item: {
  kind: string;
  status: string;
  publishedAt: Date | null;
  clientPermissionAt: Date | null;
  sortOrder: number;
  measuredOutcomes: unknown;
  translations: TranslationRow[];
}): Record<string, string> {
  const outcomes = Array.isArray(item.measuredOutcomes) ? (item.measuredOutcomes as Record<string, unknown>[]) : [];
  return {
    kind: item.kind,
    status: item.status,
    publishedAt: day(item.publishedAt),
    clientPermissionAt: day(item.clientPermissionAt),
    sortOrder: String(item.sortOrder),
    ...Object.fromEntries(
      outcomes.slice(0, MAX_OUTCOMES).flatMap((row, index) => ["metric", "value", "measuredAt", "source"].map((field) => [`outcomes.${index}.${field}`, String(row[field] ?? "")])),
    ),
    ...translationValues(item.translations, ["slug", "title", "projectType", "summary", "challenge", "solution", "body", "seoTitle", "seoDescription"]),
  };
}

export function insightValues(item: { status: string; publishedAt: Date | null; translations: TranslationRow[] }): Record<string, string> {
  return {
    status: item.status,
    publishedAt: day(item.publishedAt),
    ...translationValues(item.translations, ["slug", "title", "summary", "body", "seoTitle", "seoDescription"]),
  };
}

export function serviceValues(copies: Record<Locale, ServiceCopy>): Record<string, string> {
  return Object.fromEntries(
    contentLocales.flatMap((locale) => {
      const copy = copies[locale];
      return [
        [`${locale}.title`, copy.title],
        [`${locale}.summary`, copy.summary],
        [`${locale}.intro`, copy.intro],
        [`${locale}.audience`, copy.audience],
        [`${locale}.seoTitle`, copy.seoTitle ?? ""],
        [`${locale}.seoDescription`, copy.seoDescription ?? ""],
        ...copy.deliverables.map((text, index) => [`${locale}.deliverables.${index}`, text]),
        ...copy.includes.flatMap((item, index) => [
          [`${locale}.includes.${index}.title`, item.title],
          [`${locale}.includes.${index}.body`, item.body],
        ]),
      ];
    }),
  );
}
