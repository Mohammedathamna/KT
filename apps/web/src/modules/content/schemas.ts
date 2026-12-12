import { z } from "zod";

/**
 * URL slug of a case study or article: lowercase ASCII words separated by single hyphens.
 * Route parameters are untrusted input and are checked before any database query.
 */
export const slugSchema = z
  .string()
  .max(120)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);

/**
 * One measured result of a client project (docs/DATABASE.md 4.6): it is published only with
 * the date it was measured and the source of the measurement. No estimates, no projections.
 */
export const measuredOutcomeSchema = z.object({
  metric: z.string().trim().min(1),
  value: z.string().trim().min(1),
  measuredAt: z.iso.date(),
  source: z.string().trim().min(1),
});

export const measuredOutcomesSchema = z.array(measuredOutcomeSchema);

export type MeasuredOutcome = z.infer<typeof measuredOutcomeSchema>;
