import { z } from "zod";
import { BusinessType } from "@/generated/prisma/enums";
import { assessmentStatuses } from "./rules";

/**
 * Input validation for the assessments module (decision 0012).
 * The result schema mirrors `AssessmentResult` in packages/assessment-contract (generated from
 * the assessment service's OpenAPI): the callback body is checked here before anything is stored.
 */

function optionalText(max: number) {
  return z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((value) => (value ? value : undefined));
}

/** The public form at /assessment: no personal data (decision 0017). Field names match the input names. */
export const assessmentFormSchema = z.object({
  url: z.string().trim().min(3).max(2048),
  businessType: z.enum(BusinessType),
  country: z.string().trim().min(2).max(80),
  /** Language of the report. */
  reportLocale: z.enum(["en", "ar"]),
  /** Language of the page the form was sent from. */
  locale: z.enum(["en", "ar"]),
});
export type AssessmentFormInput = z.infer<typeof assessmentFormSchema>;
export type AssessmentFormField = keyof AssessmentFormInput;

/** The report request on the results page: the visitor becomes a lead (decision 0017). */
export const reportRequestSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().toLowerCase().max(254).pipe(z.email()),
  objective: optionalText(2000),
  /** The privacy notice checkbox: browsers send "on" when it is ticked. */
  consent: z.literal("on"),
  /** Language of the page the form was sent from. */
  locale: z.enum(["en", "ar"]),
});
export type ReportRequestInput = z.infer<typeof reportRequestSchema>;
export type ReportRequestField = keyof ReportRequestInput;

const text = z.object({ en: z.string().min(1).max(2000), ar: z.string().min(1).max(2000) });
const scoredCategory = z.enum(["PERFORMANCE", "SEO", "ACCESSIBILITY", "MOBILE", "TECHNICAL_QUALITY"]);
const check = z.enum(["pagespeed", "html", "links", "technology", "security_headers"]);

export const assessmentResultSchema = z.object({
  assessment_id: z.uuid(),
  attempt: z.int().min(1),
  status: z.enum(["SCORED", "FAILED"]),
  failure_code: z.string().max(40).nullable().optional(),
  input_url: z.string().max(2048),
  final_url: z.string().max(2048).nullable().optional(),
  engine_version: z.string().max(40),
  scoring_version: z.string().max(40),
  measured_at: z.iso.datetime({ offset: true }),
  overall_score: z.int().min(0).max(100).nullable().optional(),
  is_partial: z.boolean().default(false),
  categories: z
    .array(
      z.object({
        category: scoredCategory,
        score: z.int().min(0).max(100).nullable(),
        weight: z.int().min(0).max(100),
        status: z.enum(["MEASURED", "UNAVAILABLE"]),
      }),
    )
    .max(5)
    .default([]),
  findings: z
    .array(
      z.object({
        code: z.string().regex(/^[a-z_]+\.[a-z0-9_]+$/),
        category: z.enum([...scoredCategory.options, "SECURITY", "TECHNOLOGY"]),
        severity: z.enum(["CRITICAL", "HIGH", "MEDIUM", "LOW", "INFO"]),
        title: text,
        description: text,
        source: z.string().max(40),
        evidence: z.record(z.string(), z.unknown()).default({}),
      }),
    )
    .max(200)
    .default([]),
  limitations: z.object({
    checked: z.array(check),
    unavailable: z.array(check).default([]),
    notes: z.array(z.string().max(60)).max(20).default([]),
  }),
  signals: z
    .object({
      psi_mobile_ms: z.int().nullable().optional(),
      psi_desktop_ms: z.int().nullable().optional(),
      psi_errors: z.array(z.string().max(40)).max(10).default([]),
      lab_lcp_ms: z.number().nullable().optional(),
      field_lcp_ms: z.number().nullable().optional(),
      field_source: z.enum(["url", "origin"]).nullable().optional(),
      hosting_country: z
        .string()
        .regex(/^[A-Z]{2}$/)
        .nullable()
        .optional(),
      lighthouse_version: z.string().max(40).nullable().optional(),
    })
    .default({ psi_errors: [] }),
  artifacts: z
    .array(
      z.object({
        kind: z.enum(["pagespeed_mobile", "pagespeed_desktop"]),
        storage_key: z.string().max(300),
        sha256: z.string().regex(/^[0-9a-f]{64}$/),
        size_bytes: z.int().min(0),
        expires_at: z.iso.datetime({ offset: true }),
      }),
    )
    .max(10)
    .default([]),
});
export type AssessmentResult = z.infer<typeof assessmentResultSchema>;

export const assessmentListQuerySchema = z.object({
  status: z.enum(assessmentStatuses).optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(10_000).catch(1),
});
export type AssessmentListQuery = z.infer<typeof assessmentListQuerySchema>;
