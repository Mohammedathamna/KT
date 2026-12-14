import { z } from "zod";

/**
 * Report content, schema `report-2026.1` (decision 0013, item 3).
 *
 * `modelReportSchema` is what the model must return: findings are referenced by short refs
 * ("F1", "F2"...) that stand for real finding IDs in the prompt. Constraints the structured
 * output format cannot express (text lengths, list sizes) are checked afterwards in rules.ts.
 * `reportContentSchema` is what is stored: the same shape with real finding IDs.
 */

export const REPORT_SCHEMA_VERSION = "report-2026.1";

export const scoredCategories = ["PERFORMANCE", "SEO", "ACCESSIBILITY", "MOBILE", "TECHNICAL_QUALITY"] as const;
export const priorities = ["high", "medium", "low"] as const;
export const timings = ["now", "next", "later"] as const;

function reportShape<Ref extends z.ZodType<string>>(ref: Ref) {
  const refs = z.array(ref).describe("References of the findings this item is based on. At least one.");
  return z.object({
    executiveSummary: z.string().describe("Three to five sentences for the business owner: where the website stands and what matters most."),
    categories: z
      .array(
        z.object({
          category: z.enum(scoredCategories),
          summary: z.string().describe("Two or three sentences about this category, based only on its score and findings."),
          issues: z.array(
            z.object({
              title: z.string(),
              explanation: z.string().describe("What the finding means, in plain language."),
              businessImpact: z.string().describe("Why it matters for visitors or the business. No invented numbers."),
              priority: z.enum(priorities),
              findingRefs: refs,
            }),
          ),
        }),
      )
      .describe("One entry per scored category that was measured, in the order given."),
    security: z.object({
      summary: z.string().describe("Passive observations only. Never say the website is secure or safe."),
      observations: z.array(z.object({ title: z.string(), explanation: z.string(), findingRefs: refs })),
    }),
    actions: z
      .array(
        z.object({
          title: z.string(),
          description: z.string(),
          timing: z.enum(timings).describe("now: urgent and important; next: within a few weeks; later: improvements."),
          findingRefs: refs,
        }),
      )
      .describe("A prioritized plan, most important first."),
    suggestions: z
      .array(z.object({ title: z.string(), description: z.string() }))
      .describe("Ideas that the findings do not prove. They are shown separately as unverified suggestions."),
  });
}

export const modelReportSchema = reportShape(z.string().describe('A finding reference such as "F3".'));
export type ModelReport = z.infer<typeof modelReportSchema>;

const stored = reportShape(z.uuid());
/** Stored content: real finding IDs in `findingRefs`. */
export const reportContentSchema = stored;
export type ReportContent = z.infer<typeof reportContentSchema>;

export const reportListQuerySchema = z.object({
  status: z.enum(["GENERATING", "DRAFT", "APPROVED", "SENT", "FAILED"]).optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(10_000).catch(1),
});
export type ReportListQuery = z.infer<typeof reportListQuerySchema>;
