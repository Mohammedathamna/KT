import { describe, expect, it } from "vitest";
import {
  amountInputValue,
  canConvertLead,
  defaultValidUntil,
  isPastValidity,
  isProposalEditable,
  leadStatusAfterProposal,
  nextProposalStatuses,
  parseAmount,
  readConversionForm,
  readProposalForm,
  readScope,
} from "./proposal-rules";

const now = new Date("2026-12-14T15:00:00Z");

const validForm = {
  title: "Website redesign",
  locale: "ar",
  summary: "A new website.",
  items: "- Design\n* Build\n\n• Launch\r\n",
  notes: "",
  amount: "1,500.50",
  currency: "USD",
  validUntil: "2026-12-14",
};

describe("parseAmount", () => {
  it("reads amounts in minor units with the currency's decimals", () => {
    expect(parseAmount("1500", "USD")).toBe(150000);
    expect(parseAmount("1,500.5", "SAR")).toBe(150050);
    expect(parseAmount("12.345", "JOD")).toBe(12345);
    expect(parseAmount("12.5", "JOD")).toBe(12500);
  });

  it("reads Arabic-Indic digits and the Arabic decimal separator", () => {
    expect(parseAmount("١٢٠٠٫٥", "AED")).toBe(120050);
    expect(parseAmount("۳۰۰", "USD")).toBe(30000);
  });

  it("rejects too many decimals, zero, negatives, text and amounts over the limit", () => {
    expect(parseAmount("12.345", "USD")).toBeNull();
    expect(parseAmount("12.3456", "JOD")).toBeNull();
    expect(parseAmount("0", "USD")).toBeNull();
    expect(parseAmount("-5", "USD")).toBeNull();
    expect(parseAmount("abc", "USD")).toBeNull();
    expect(parseAmount("1e5", "USD")).toBeNull();
    expect(parseAmount("1000000", "JOD")).toBe(1_000_000_000);
    expect(parseAmount("1000000.01", "USD")).toBeNull();
  });

  it("gives the stored amount back in the form's format", () => {
    expect(amountInputValue(150050, "USD")).toBe("1500.50");
    expect(amountInputValue(12345, "JOD")).toBe("12.345");
  });
});

describe("readProposalForm", () => {
  it("accepts a complete form and splits the scope into items", () => {
    const result = readProposalForm(validForm, now);
    expect(result).toEqual({
      ok: true,
      data: {
        title: "Website redesign",
        locale: "ar",
        scope: { summary: "A new website.", items: ["Design", "Build", "Launch"], notes: null },
        amountMinor: 150050,
        currency: "USD",
        validUntil: new Date("2026-12-14T00:00:00Z"),
      },
    });
  });

  it("reports each missing or wrong field", () => {
    const result = readProposalForm({ ...validForm, title: " ", items: "", amount: "1.2345", validUntil: "2026-12-13", locale: "fr" }, now);
    expect(result).toEqual({
      ok: false,
      errors: { title: "required", items: "required", amount: "amount", validUntil: "pastDate", locale: "required" },
    });
  });

  it("limits the number and length of scope items", () => {
    const many = Array.from({ length: 31 }, (_, index) => `Item ${index}`).join("\n");
    expect(readProposalForm({ ...validForm, items: many }, now)).toMatchObject({ ok: false, errors: { items: "tooLong" } });
    expect(readProposalForm({ ...validForm, items: "x".repeat(301) }, now)).toMatchObject({ ok: false, errors: { items: "tooLong" } });
  });

  it("does not accept a currency outside the list", () => {
    expect(readProposalForm({ ...validForm, currency: "EUR" }, now)).toMatchObject({ ok: false, errors: { currency: "required" } });
  });
});

describe("proposal status", () => {
  it("follows draft → sent → accepted, rejected or expired", () => {
    expect(nextProposalStatuses("DRAFT")).toEqual(["SENT"]);
    expect(nextProposalStatuses("SENT")).toEqual(["ACCEPTED", "REJECTED", "EXPIRED"]);
    expect(nextProposalStatuses("ACCEPTED")).toEqual([]);
    expect(nextProposalStatuses("REJECTED")).toEqual([]);
    expect(isProposalEditable("DRAFT")).toBe(true);
    expect(isProposalEditable("SENT")).toBe(false);
  });

  it("moves the lead forward only when it makes sense", () => {
    expect(leadStatusAfterProposal("SENT", "QUALIFIED")).toBe("PROPOSAL_SENT");
    expect(leadStatusAfterProposal("SENT", "NEW")).toBe("PROPOSAL_SENT");
    expect(leadStatusAfterProposal("SENT", "NEGOTIATION")).toBeNull();
    expect(leadStatusAfterProposal("SENT", "WON")).toBeNull();
    expect(leadStatusAfterProposal("ACCEPTED", "NEGOTIATION")).toBe("WON");
    expect(leadStatusAfterProposal("ACCEPTED", "WON")).toBeNull();
    expect(leadStatusAfterProposal("REJECTED", "PROPOSAL_SENT")).toBeNull();
  });

  it("warns about a sent proposal past its validity date", () => {
    expect(isPastValidity("SENT", new Date("2026-12-13T00:00:00Z"), now)).toBe(true);
    expect(isPastValidity("SENT", new Date("2026-12-14T00:00:00Z"), now)).toBe(false);
    expect(isPastValidity("ACCEPTED", new Date("2026-01-01T00:00:00Z"), now)).toBe(false);
  });

  it("is valid for 30 days by default", () => {
    expect(defaultValidUntil(now)).toBe("2027-01-13");
  });

  it("reads a malformed scope as empty", () => {
    expect(readScope({ summary: 1 })).toEqual({ summary: "", items: [], notes: null });
  });
});

describe("conversion", () => {
  it("is possible once, for a won lead", () => {
    expect(canConvertLead("WON", false)).toBe(true);
    expect(canConvertLead("WON", true)).toBe(false);
    expect(canConvertLead("NEGOTIATION", false)).toBe(false);
  });

  it("reads the organization form", () => {
    expect(readConversionForm({ name: " Acme ", country: "sa", defaultLocale: "ar" })).toEqual({
      ok: true,
      data: { name: "Acme", country: "SA", defaultLocale: "ar" },
    });
    expect(readConversionForm({ name: "Acme", country: "", defaultLocale: "en" })).toMatchObject({ ok: true, data: { country: null } });
    expect(readConversionForm({ name: "", country: "Saudi", defaultLocale: "de" })).toEqual({
      ok: false,
      errors: { name: "required", country: "country", defaultLocale: "required" },
    });
  });
});
