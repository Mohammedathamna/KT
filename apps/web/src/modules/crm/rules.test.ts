import { describe, expect, it } from "vitest";
import { followUpDateToUtc, isFollowUpOverdue, isHoneypotFilled, leadSourceFor } from "./rules";
import {
  leadAssignmentSchema,
  leadFollowUpSchema,
  leadFormSchema,
  leadListQuerySchema,
  leadStatusChangeSchema,
} from "./schemas";

const validForm = {
  requestType: "consultation",
  name: "  Lina Haddad ",
  email: " Lina@Example.COM ",
  phone: "",
  businessName: "",
  businessType: "ECOMMERCE",
  country: "",
  message: "We want a faster online store.",
  consent: "on",
  locale: "ar",
};
const leadId = "01939a2c-0000-7000-8000-000000000042";

describe("lead form", () => {
  it("normalizes a valid submission", () => {
    const result = leadFormSchema.parse(validForm);
    expect(result.name).toBe("Lina Haddad");
    expect(result.email).toBe("lina@example.com");
    expect(result.phone).toBeUndefined();
    expect(result.businessName).toBeUndefined();
  });

  it("requires consent to the privacy notice", () => {
    expect(leadFormSchema.safeParse({ ...validForm, consent: undefined }).success).toBe(false);
  });

  it("rejects an invalid email, a short message and a malformed phone number", () => {
    const result = leadFormSchema.safeParse({ ...validForm, email: "not-an-email", message: "Hi", phone: "call me" });
    expect(result.success).toBe(false);
    const fields = result.error?.issues.map((issue) => issue.path[0]);
    expect(fields).toEqual(expect.arrayContaining(["email", "message", "phone"]));
  });

  it("accepts an international phone number", () => {
    expect(leadFormSchema.parse({ ...validForm, phone: "+971 (50) 123-4567" }).phone).toBe("+971 (50) 123-4567");
  });

  it("maps the request type to the lead source", () => {
    expect(leadSourceFor("consultation")).toBe("CONSULTATION");
    expect(leadSourceFor("message")).toBe("CONTACT_FORM");
  });

  it("detects a filled honeypot", () => {
    expect(isHoneypotFilled("https://spam.example")).toBe(true);
    expect(isHoneypotFilled("")).toBe(false);
    expect(isHoneypotFilled(null)).toBe(false);
  });
});

describe("lead admin inputs", () => {
  it("requires a reason when a lead is lost", () => {
    expect(leadStatusChangeSchema.safeParse({ leadId, status: "LOST" }).success).toBe(false);
    expect(leadStatusChangeSchema.safeParse({ leadId, status: "LOST", lostReason: "Budget" }).success).toBe(true);
    expect(leadStatusChangeSchema.safeParse({ leadId, status: "CONTACTED" }).success).toBe(true);
  });

  it("rejects unknown statuses and malformed ids", () => {
    expect(leadStatusChangeSchema.safeParse({ leadId, status: "DELETED" }).success).toBe(false);
    expect(leadStatusChangeSchema.safeParse({ leadId: "1", status: "NEW" }).success).toBe(false);
  });

  it("treats an empty assignee and an empty date as clearing the value", () => {
    expect(leadAssignmentSchema.parse({ leadId, assigneeId: "" }).assigneeId).toBeUndefined();
    expect(leadFollowUpSchema.parse({ leadId, date: "" }).date).toBeUndefined();
    expect(leadFollowUpSchema.safeParse({ leadId, date: "2026-13-40" }).success).toBe(false);
  });

  it("falls back to safe defaults for a malformed list query", () => {
    expect(leadListQuerySchema.parse({ status: "NOPE", page: "-3" })).toEqual({ status: undefined, q: undefined, page: 1 });
    expect(leadListQuerySchema.parse({ status: "WON", q: " acme ", page: "2" })).toEqual({ status: "WON", q: "acme", page: 2 });
  });
});

describe("follow-up dates", () => {
  const now = new Date("2026-12-13T15:00:00Z");

  it("stores the date as midnight UTC", () => {
    expect(followUpDateToUtc("2026-12-20")?.toISOString()).toBe("2026-12-20T00:00:00.000Z");
    expect(followUpDateToUtc(undefined)).toBeNull();
  });

  it("is overdue only after the day has passed, and never for closed leads", () => {
    expect(isFollowUpOverdue(new Date("2026-12-12T00:00:00Z"), "CONTACTED", now)).toBe(true);
    expect(isFollowUpOverdue(new Date("2026-12-13T00:00:00Z"), "CONTACTED", now)).toBe(false);
    expect(isFollowUpOverdue(new Date("2026-12-01T00:00:00Z"), "WON", now)).toBe(false);
    expect(isFollowUpOverdue(null, "NEW", now)).toBe(false);
  });
});
