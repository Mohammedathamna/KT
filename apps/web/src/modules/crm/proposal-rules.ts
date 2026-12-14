import { z } from "zod";
import { type Currency, currencies, currencyDigits, type LeadStatus, type ProposalStatus } from "./constants";

/**
 * Proposal and conversion rules (decision 0015). Pure functions, tested in
 * proposal-rules.test.ts: form values in, validated data or field errors out.
 */

type Values = Record<string, unknown>;
export type ErrorCode = "required" | "tooLong" | "amount" | "date" | "pastDate" | "country";
export type FieldErrors = Record<string, ErrorCode>;
export type FormResult<T> = { ok: true; data: T } | { ok: false; errors: FieldErrors };

const str = (values: Values, name: string) => {
  const value = values[name];
  return typeof value === "string" ? value.replace(/\r\n/g, "\n").trim() : "";
};

/** The largest total, in the currency's main unit. */
export const MAX_PROPOSAL_AMOUNT = 1_000_000;
export const MAX_SCOPE_ITEMS = 30;

const limits = { title: 160, summary: 3000, item: 300, notes: 2000, organizationName: 160 } as const;

/** Arabic-Indic and Persian digits and the Arabic decimal separator, typed on an Arabic keyboard. */
function toAsciiNumber(input: string): string {
  return input
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0))
    .replace(/٫/g, ".")
    .replace(/[\s,٬]/g, "");
}

/** "1,500.5" in USD → 150050. Null when it is not a positive amount the currency can hold. */
export function parseAmount(input: string, currency: Currency): number | null {
  const text = toAsciiNumber(input);
  const match = /^(\d{1,7})(?:\.(\d+))?$/.exec(text);
  if (!match) return null;
  const digits = currencyDigits[currency];
  const fraction = match[2] ?? "";
  if (fraction.length > digits) return null;
  const minor = Number(match[1]) * 10 ** digits + Number(fraction.padEnd(digits, "0"));
  if (minor <= 0 || minor > MAX_PROPOSAL_AMOUNT * 10 ** digits) return null;
  return minor;
}

/** 150050 in USD → "1500.50", the value shown again in the amount field. */
export function amountInputValue(amountMinor: number, currency: Currency): string {
  const digits = currencyDigits[currency];
  return (amountMinor / 10 ** digits).toFixed(digits);
}

/** The amount in the currency's main unit, for number formatting. */
export function amountMajor(amountMinor: number, currency: Currency): number {
  return amountMinor / 10 ** currencyDigits[currency];
}

export interface ProposalScope {
  summary: string;
  items: string[];
  notes: string | null;
}

export interface ProposalInput {
  title: string;
  locale: "en" | "ar";
  scope: ProposalScope;
  amountMinor: number;
  currency: Currency;
  validUntil: Date;
}

const scopeSchema = z.object({
  summary: z.string(),
  items: z.array(z.string()),
  notes: z.string().nullable(),
});

/** The stored scope json, or an empty one if it is malformed. */
export function readScope(value: unknown): ProposalScope {
  const parsed = scopeSchema.safeParse(value);
  return parsed.success ? parsed.data : { summary: "", items: [], notes: null };
}

/** A calendar date (YYYY-MM-DD) as midnight UTC, or null. */
export function dateFromInput(value: string): Date | null {
  const parsed = z.iso.date().safeParse(value);
  return parsed.success ? new Date(`${parsed.data}T00:00:00.000Z`) : null;
}

/** Midnight UTC of today, to compare with stored calendar dates. */
export function startOfUtcDay(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

/** Reads the proposal form. The validity date may not be in the past. */
export function readProposalForm(values: Values, now: Date): FormResult<ProposalInput> {
  const errors: FieldErrors = {};
  const title = str(values, "title");
  if (!title) errors.title = "required";
  else if (title.length > limits.title) errors.title = "tooLong";

  const locale = z.enum(["en", "ar"]).safeParse(str(values, "locale"));
  if (!locale.success) errors.locale = "required";

  const summary = str(values, "summary");
  if (!summary) errors.summary = "required";
  else if (summary.length > limits.summary) errors.summary = "tooLong";

  const items = str(values, "items")
    .split("\n")
    .map((line) => line.replace(/^[-*•]\s*/, "").trim())
    .filter(Boolean);
  if (items.length === 0) errors.items = "required";
  else if (items.length > MAX_SCOPE_ITEMS || items.some((item) => item.length > limits.item)) errors.items = "tooLong";

  const notes = str(values, "notes");
  if (notes.length > limits.notes) errors.notes = "tooLong";

  const currency = z.enum(currencies as [Currency, ...Currency[]]).safeParse(str(values, "currency"));
  if (!currency.success) errors.currency = "required";
  const amountText = str(values, "amount");
  const amountMinor = currency.success && amountText ? parseAmount(amountText, currency.data) : null;
  if (!amountText) errors.amount = "required";
  else if (currency.success && amountMinor === null) errors.amount = "amount";

  const validUntil = dateFromInput(str(values, "validUntil"));
  if (!validUntil) errors.validUntil = "date";
  else if (validUntil < startOfUtcDay(now)) errors.validUntil = "pastDate";

  if (Object.keys(errors).length > 0 || !locale.success || !currency.success || amountMinor === null || !validUntil) {
    return { ok: false, errors };
  }
  return {
    ok: true,
    data: {
      title,
      locale: locale.data,
      scope: { summary, items, notes: notes || null },
      amountMinor,
      currency: currency.data,
      validUntil,
    },
  };
}

/** The statuses a proposal can move to from its current one. */
export function nextProposalStatuses(status: ProposalStatus): readonly ProposalStatus[] {
  switch (status) {
    case "DRAFT":
      return ["SENT"];
    case "SENT":
      return ["ACCEPTED", "REJECTED", "EXPIRED"];
    default:
      return [];
  }
}

/** Only a draft can be edited, so the record matches what was sent. */
export function isProposalEditable(status: ProposalStatus): boolean {
  return status === "DRAFT";
}

const beforeProposal: readonly LeadStatus[] = ["NEW", "ASSESSMENT_PENDING", "ASSESSMENT_COMPLETED", "CONTACTED", "QUALIFIED"];

/** The lead status a proposal change leads to, or null when the lead stays as it is. */
export function leadStatusAfterProposal(proposalStatus: ProposalStatus, leadStatus: LeadStatus): LeadStatus | null {
  if (proposalStatus === "SENT" && beforeProposal.includes(leadStatus)) return "PROPOSAL_SENT";
  if (proposalStatus === "ACCEPTED" && leadStatus !== "WON") return "WON";
  return null;
}

/** A sent proposal whose validity date has passed (the page suggests marking it expired). */
export function isPastValidity(status: ProposalStatus, validUntil: Date, now: Date): boolean {
  return status === "SENT" && validUntil < startOfUtcDay(now);
}

/** A lead is converted once, and only after it is won. */
export function canConvertLead(status: LeadStatus, alreadyConverted: boolean): boolean {
  return status === "WON" && !alreadyConverted;
}

export interface ConversionInput {
  name: string;
  country: string | null;
  defaultLocale: "en" | "ar";
}

/** Reads the conversion form: the organization's name, ISO country code and language. */
export function readConversionForm(values: Values): FormResult<ConversionInput> {
  const errors: FieldErrors = {};
  const name = str(values, "name");
  if (!name) errors.name = "required";
  else if (name.length > limits.organizationName) errors.name = "tooLong";
  const country = str(values, "country").toUpperCase();
  if (country && !/^[A-Z]{2}$/.test(country)) errors.country = "country";
  const locale = z.enum(["en", "ar"]).safeParse(str(values, "defaultLocale"));
  if (!locale.success) errors.defaultLocale = "required";
  if (Object.keys(errors).length > 0 || !locale.success) return { ok: false, errors };
  return { ok: true, data: { name, country: country || null, defaultLocale: locale.data } };
}

/** A new proposal is valid for 30 days by default (YYYY-MM-DD for the date field). */
export function defaultValidUntil(now: Date): string {
  const date = startOfUtcDay(now);
  date.setUTCDate(date.getUTCDate() + 30);
  return date.toISOString().slice(0, 10);
}
