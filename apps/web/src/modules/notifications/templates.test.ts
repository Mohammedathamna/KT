import { describe, expect, it } from "vitest";
import { newLeadEmail, reportReadyEmail } from "./templates";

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

describe("reportReadyEmail", () => {
  const input = {
    name: "Sara\r\nBcc: x@example.com",
    host: "shop.example.com",
    reportUrl: "https://keeptrack.example/ar/reports/abc",
    expiresAt: new Date("2027-01-13T10:00:00Z"),
  };

  it("is written in the report's language with the link and its expiry", () => {
    const arabic = reportReadyEmail({ ...input, locale: "ar" });
    expect(arabic.subject).toBe("تقرير فحص موقع shop.example.com جاهز");
    expect(arabic.text).toContain("https://keeptrack.example/ar/reports/abc");
    const english = reportReadyEmail({ ...input, locale: "en" });
    expect(english.subject).toBe("Your assessment report for shop.example.com is ready");
    expect(english.text).toContain("works until January 13, 2027");
  });

  it("keeps the name on one line", () => {
    expect(reportReadyEmail({ ...input, locale: "en" }).text.split("\n")[0]).toBe("Hello Sara Bcc: x@example.com,");
  });
});
