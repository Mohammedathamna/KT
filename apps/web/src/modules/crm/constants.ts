/** CRM value lists, shared by validation (schemas.ts) and forms. No dependencies, so forms stay small. */

export const leadStatuses = [
  "NEW",
  "ASSESSMENT_PENDING",
  "ASSESSMENT_COMPLETED",
  "CONTACTED",
  "QUALIFIED",
  "PROPOSAL_SENT",
  "NEGOTIATION",
  "WON",
  "LOST",
] as const;
export type LeadStatus = (typeof leadStatuses)[number];

export const businessTypes = ["ECOMMERCE", "SERVICE_BUSINESS", "OTHER"] as const;
export type BusinessType = (typeof businessTypes)[number];

/** The two choices on the Contact page form. */
export const requestTypes = ["consultation", "message"] as const;
export type RequestType = (typeof requestTypes)[number];
