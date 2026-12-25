import { describe, expect, it } from "vitest";
import { assessmentFormSchema, reportRequestSchema } from "./schemas";

describe("assessmentFormSchema (decision 0017)", () => {
  const scan = { url: "example.com", businessType: "ECOMMERCE", country: "Jordan", reportLocale: "ar", locale: "en" };

  it("needs no contact details", () => {
    expect(assessmentFormSchema.parse(scan)).toEqual(scan);
  });

  it("drops contact details sent anyway, so they are never stored", () => {
    expect(assessmentFormSchema.parse({ ...scan, name: "Lina", email: "lina@example.com" })).toEqual(scan);
  });
});

describe("reportRequestSchema (decision 0017)", () => {
  const request = { name: "Lina", email: " Lina@Example.com ", objective: "", consent: "on", locale: "ar" };

  it("normalizes the email and leaves an empty objective out", () => {
    const parsed = reportRequestSchema.parse(request);
    expect(parsed.email).toBe("lina@example.com");
    expect(parsed.objective).toBeUndefined();
  });

  it.each([
    ["name", { name: "" }],
    ["email", { email: "lina" }],
    ["consent", { consent: undefined }],
  ])("refuses a request without a valid %s", (field, change) => {
    const parsed = reportRequestSchema.safeParse({ ...request, ...change });
    expect(parsed.success).toBe(false);
    expect(parsed.error?.issues.map((issue) => issue.path[0])).toEqual([field]);
  });
});
