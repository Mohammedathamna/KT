import { randomUUID } from "node:crypto";
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import { getDb } from "@/lib/db";
import { submitAssessmentForm } from "@/modules/assessments/service";

/**
 * The form tells "this website does not exist" from "the address could not be checked now"
 * (SECURITY.md section 3.2). The assessment service is replaced, PostgreSQL and Redis are real.
 */
const db = getDb();
const host = "dns-form.example.com";

function engine(urlCheck: Response) {
  vi.stubGlobal("fetch", async (input: string) => (input.endsWith("/url-check") ? urlCheck : Response.json({}, { status: 202 })));
}
const submit = () =>
  submitAssessmentForm(
    { url: host, businessType: "ECOMMERCE", country: "Jordan", reportLocale: "en", locale: "en" },
    { ip: `test-${randomUUID()}`, userAgent: null },
  );
const saved = () => db.website.count({ where: { host } });

describe("assessment form and DNS", () => {
  afterEach(async () => {
    vi.unstubAllGlobals();
    await db.website.deleteMany({ where: { host } });
  });
  afterAll(() => db.$disconnect());

  it("accepts the request while DNS gives no answer: the worker checks the address again", async () => {
    engine(Response.json({ detail: "DNS_UNAVAILABLE" }, { status: 503 }));
    expect(await submit()).toMatchObject({ status: "created" });
    expect(await saved()).toBe(1);
  });

  it.each([
    ["DNS_NO_ADDRESS", "unresolvable"],
    ["ADDRESS_BLOCKED", "internal"],
  ])("still refuses %s and saves nothing", async (code, problem) => {
    engine(Response.json({ ok: false, normalized_url: null, code }));
    expect(await submit()).toEqual({ status: "url-refused", problem });
    expect(await saved()).toBe(0);
  });
});
