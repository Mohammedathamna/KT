import { describe, expect, it } from "vitest";
import { readCaseStudyForm, readInsightForm, readServiceForm } from "./admin-form";

const now = new Date("2026-12-14T12:00:00Z");

const english = {
  "en.slug": "shop-relaunch",
  "en.title": "Shop relaunch",
  "en.projectType": "E-commerce",
  "en.summary": "A faster shop.",
  "en.challenge": "Slow pages.",
  "en.solution": "A new build.",
};

describe("readCaseStudyForm", () => {
  it("accepts one complete language and publishes now when no date is given", () => {
    const result = readCaseStudyForm({ kind: "CONCEPT", status: "PUBLISHED", ...english }, now);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.publishedAt).toEqual(now);
    expect(Object.keys(result.data.translations)).toEqual(["en"]);
    expect(result.data.translations.en?.body).toBeNull();
  });

  it("requires a started language to be complete, and at least one language", () => {
    const partial = readCaseStudyForm({ kind: "CONCEPT", status: "DRAFT", ...english, "ar.title": "عنوان" }, now);
    expect(partial).toMatchObject({ ok: false, errors: { "ar.slug": "required", "ar.summary": "required" } });
    expect(readCaseStudyForm({ kind: "CONCEPT", status: "DRAFT" }, now)).toMatchObject({ ok: false, errors: { form: "noLanguage" } });
  });

  it("refuses a bad slug and an unknown kind", () => {
    expect(readCaseStudyForm({ kind: "CLIENT", status: "DRAFT", ...english, "en.slug": "Shop Relaunch!" }, now)).toMatchObject({
      ok: false,
      errors: { kind: "required", "en.slug": "slug" },
    });
  });

  it("needs the client's permission to publish a client project", () => {
    expect(readCaseStudyForm({ kind: "CLIENT_PROJECT", status: "PUBLISHED", ...english }, now)).toMatchObject({
      ok: false,
      errors: { clientPermissionAt: "permissionRequired" },
    });
    expect(readCaseStudyForm({ kind: "CLIENT_PROJECT", status: "DRAFT", ...english }, now).ok).toBe(true);
    expect(readCaseStudyForm({ kind: "CLIENT_PROJECT", status: "PUBLISHED", clientPermissionAt: "2026-12-01", ...english }, now).ok).toBe(true);
  });

  it("accepts measured outcomes only for client projects, each with a date and a source", () => {
    const outcome = { "outcomes.0.metric": "Load time", "outcomes.0.value": "1.8 s", "outcomes.0.measuredAt": "2026-11-30", "outcomes.0.source": "PageSpeed" };
    const concept = readCaseStudyForm({ kind: "CONCEPT", status: "DRAFT", ...english, ...outcome }, now);
    expect(concept).toMatchObject({ ok: false, errors: { "outcomes.0.metric": "outcomesClientOnly" } });
    const client = readCaseStudyForm({ kind: "CLIENT_PROJECT", status: "DRAFT", ...english, ...outcome }, now);
    expect(client.ok && client.data.measuredOutcomes).toEqual([{ metric: "Load time", value: "1.8 s", measuredAt: "2026-11-30", source: "PageSpeed" }]);
    const missing = readCaseStudyForm({ kind: "CLIENT_PROJECT", status: "DRAFT", ...english, ...outcome, "outcomes.0.source": "", "outcomes.0.measuredAt": "soon" }, now);
    expect(missing).toMatchObject({ ok: false, errors: { "outcomes.0.source": "required", "outcomes.0.measuredAt": "date" } });
  });
});

describe("readInsightForm", () => {
  it("keeps a scheduled date and needs a body", () => {
    const base = { "ar.slug": "first-article", "ar.title": "مقال", "ar.summary": "ملخص", "ar.body": "الفقرة الأولى.\n\nالثانية." };
    const scheduled = readInsightForm({ status: "PUBLISHED", publishedAt: "2027-01-05", ...base }, now);
    expect(scheduled.ok && scheduled.data.publishedAt).toEqual(new Date("2027-01-05T00:00:00Z"));
    expect(readInsightForm({ status: "DRAFT", ...base, "ar.body": "" }, now)).toMatchObject({ ok: false, errors: { "ar.body": "required" } });
  });
});

describe("readServiceForm", () => {
  const language = (locale: string) => ({
    [`${locale}.title`]: "Service",
    [`${locale}.summary`]: "Summary",
    [`${locale}.intro`]: "Intro",
    [`${locale}.audience`]: "Audience",
    ...Object.fromEntries([0, 1, 2].map((i) => [`${locale}.deliverables.${i}`, `Deliverable ${i}`])),
    ...Object.fromEntries([0, 1, 2, 3].flatMap((i) => [[`${locale}.includes.${i}.title`, `Item ${i}`], [`${locale}.includes.${i}.body`, `Body ${i}`]])),
  });

  it("needs both languages complete", () => {
    expect(readServiceForm({ ...language("en"), ...language("ar") }).ok).toBe(true);
    const result = readServiceForm({ ...language("en"), ...language("ar"), "ar.includes.2.body": "" });
    expect(result).toMatchObject({ ok: false, errors: { "ar.includes.2.body": "required" } });
  });
});
