import { z } from "zod";
import { businessTypes, leadStatuses, requestTypes } from "./constants";

export { businessTypes, type BusinessType, leadStatuses, type LeadStatus, requestTypes, type RequestType } from "./constants";

/** Input validation for the CRM module (docs/DATABASE.md 4.2, decision 0011). */

/** Trimmed optional text; an empty field counts as not given. */
function optionalText(max: number) {
  return z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((value) => (value ? value : undefined));
}

const uuid = z.uuid();

/** The public Contact page form. Field names match the form's input names. */
export const leadFormSchema = z.object({
  requestType: z.enum(requestTypes),
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().toLowerCase().max(254).pipe(z.email()),
  phone: optionalText(40).pipe(
    z
      .string()
      .regex(/^\+?[0-9 ()-]{6,40}$/)
      .optional(),
  ),
  businessName: optionalText(160),
  businessType: z.enum(businessTypes),
  country: optionalText(80),
  message: z.string().trim().min(10).max(4000),
  /** The privacy notice checkbox: browsers send "on" when it is ticked. */
  consent: z.literal("on"),
  locale: z.enum(["en", "ar"]),
});
export type LeadFormInput = z.infer<typeof leadFormSchema>;
export type LeadFormField = keyof LeadFormInput;

export const leadStatusChangeSchema = z
  .object({
    leadId: uuid,
    status: z.enum(leadStatuses),
    lostReason: optionalText(500),
  })
  .refine((value) => value.status !== "LOST" || Boolean(value.lostReason), {
    path: ["lostReason"],
    message: "A reason is required when a lead is lost",
  });

export const leadNoteSchema = z.object({
  leadId: uuid,
  body: z.string().trim().min(1).max(5000),
});

export const leadAssignmentSchema = z.object({
  leadId: uuid,
  /** Empty means "nobody". */
  assigneeId: optionalText(64).pipe(uuid.optional()),
});

export const leadFollowUpSchema = z.object({
  leadId: uuid,
  /** A calendar date (YYYY-MM-DD); empty clears it. */
  date: optionalText(10).pipe(z.iso.date().optional()),
});

export const leadListQuerySchema = z.object({
  status: z.enum(leadStatuses).optional().catch(undefined),
  q: optionalText(100).catch(undefined),
  page: z.coerce.number().int().min(1).max(10_000).catch(1),
});
export type LeadListQuery = z.infer<typeof leadListQuerySchema>;
