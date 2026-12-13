import { describe, expect, it } from "vitest";
import { newLeadEmail } from "./templates";

describe("newLeadEmail", () => {
  const input = {
    leadId: "01939a2c-0000-7000-8000-000000000042",
    source: "CONSULTATION",
    businessType: "ECOMMERCE",
    locale: "ar",
    siteUrl: "https://keeptrack.example",
  };

  it("names the request type and links to the lead in the admin", () => {
    const email = newLeadEmail(input);
    expect(email.subject).toBe("New lead: Consultation request");
    expect(email.text).toContain("https://keeptrack.example/admin/leads/01939a2c-0000-7000-8000-000000000042");
    expect(email.text).toContain("Business type: E-commerce");
    expect(email.text).toContain("Language: Arabic");
  });

  it("contains nothing but the identifiers and labels it is given", () => {
    const email = newLeadEmail({ ...input, source: "CONTACT_FORM", businessType: "OTHER", locale: "en" });
    expect(email.subject).toBe("New lead: Contact form message");
    expect(email.text).not.toMatch(/@/);
  });
});
