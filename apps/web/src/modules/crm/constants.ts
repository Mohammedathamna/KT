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

/** Proposals (decision 0015). */
export const proposalStatuses = ["DRAFT", "SENT", "ACCEPTED", "REJECTED", "EXPIRED"] as const;
export type ProposalStatus = (typeof proposalStatuses)[number];

/** ISO 4217 codes allowed in proposals, with their decimal places (JOD uses fils, 1/1000). */
export const currencyDigits = { USD: 2, SAR: 2, AED: 2, JOD: 3 } as const;
export type Currency = keyof typeof currencyDigits;
export const currencies = Object.keys(currencyDigits) as Currency[];
