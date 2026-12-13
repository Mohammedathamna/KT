import type { LeadStatus, RequestType } from "./schemas";

/** CRM business rules: pure functions, tested in rules.test.ts. */

export type LeadSourceFromForm = "CONSULTATION" | "CONTACT_FORM";

export function leadSourceFor(requestType: RequestType): LeadSourceFromForm {
  return requestType === "consultation" ? "CONSULTATION" : "CONTACT_FORM";
}

/**
 * The hidden honeypot field is invisible to people and skipped by keyboard and screen
 * readers; bots that fill every field give themselves away.
 */
export const HONEYPOT_FIELD = "website";

export function isHoneypotFilled(value: unknown): boolean {
  return typeof value === "string" && value.trim().length > 0;
}

/** A closed lead no longer needs follow-up reminders. */
export function isClosedStatus(status: LeadStatus): boolean {
  return status === "WON" || status === "LOST";
}

/** A follow-up date (YYYY-MM-DD) is stored as midnight UTC of that day. */
export function followUpDateToUtc(date: string | undefined): Date | null {
  return date ? new Date(`${date}T00:00:00.000Z`) : null;
}

/** Overdue when the follow-up day has passed and the lead is still open. */
export function isFollowUpOverdue(nextFollowUpAt: Date | null, status: LeadStatus, now: Date): boolean {
  if (!nextFollowUpAt || isClosedStatus(status)) return false;
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  return nextFollowUpAt < today;
}

export const LEADS_PAGE_SIZE = 25;
