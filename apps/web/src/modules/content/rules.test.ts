import { describe, expect, it } from "vitest";
import { caseStudyLabel, isCaseStudyVisible, isPublished, publishableOutcomes, toParagraphs } from "./rules";
import { slugSchema } from "./schemas";

const now = new Date("2026-12-12T12:00:00Z");
const past = new Date("2026-12-01T00:00:00Z");
const future = new Date("2027-01-01T00:00:00Z");

describe("caseStudyLabel", () => {
  it("labels concept projects and internal demos, never client projects", () => {
    expect(caseStudyLabel("CONCEPT")).toBe("concept");
    expect(caseStudyLabel("INTERNAL_DEMO")).toBe("internalDemo");
    expect(caseStudyLabel("CLIENT_PROJECT")).toBeNull();
  });
});

describe("isPublished", () => {
  it("requires the PUBLISHED status and a publication date that has passed", () => {
    expect(isPublished({ status: "PUBLISHED", publishedAt: past }, now)).toBe(true);
    expect(isPublished({ status: "PUBLISHED", publishedAt: future }, now)).toBe(false);
    expect(isPublished({ status: "PUBLISHED", publishedAt: null }, now)).toBe(false);
    expect(isPublished({ status: "DRAFT", publishedAt: past }, now)).toBe(false);
    expect(isPublished({ status: "ARCHIVED", publishedAt: past }, now)).toBe(false);
  });
});

describe("isCaseStudyVisible", () => {
  const published = { status: "PUBLISHED", publishedAt: past } as const;

  it("shows concept projects without client permission", () => {
    expect(isCaseStudyVisible({ ...published, kind: "CONCEPT", clientPermissionAt: null }, now)).toBe(true);
  });

  it("hides a client project without the client's permission", () => {
    expect(isCaseStudyVisible({ ...published, kind: "CLIENT_PROJECT", clientPermissionAt: null }, now)).toBe(false);
    expect(isCaseStudyVisible({ ...published, kind: "CLIENT_PROJECT", clientPermissionAt: past }, now)).toBe(true);
  });

  it("hides drafts", () => {
    expect(isCaseStudyVisible({ status: "DRAFT", publishedAt: null, kind: "CONCEPT", clientPermissionAt: null }, now)).toBe(
      false,
    );
  });
});

describe("publishableOutcomes", () => {
  const valid = [{ metric: "Mobile load time", value: "2.1 s", measuredAt: "2026-11-30", source: "PageSpeed Insights" }];

  it("returns valid measured outcomes of a client project", () => {
    expect(publishableOutcomes("CLIENT_PROJECT", valid)).toEqual(valid);
  });

  it("never shows outcomes on concept projects or internal demos", () => {
    expect(publishableOutcomes("CONCEPT", valid)).toEqual([]);
    expect(publishableOutcomes("INTERNAL_DEMO", valid)).toEqual([]);
  });

  it("shows nothing when any entry lacks a measurement date or source", () => {
    expect(publishableOutcomes("CLIENT_PROJECT", [...valid, { metric: "Conversions", value: "+40%" }])).toEqual([]);
    expect(publishableOutcomes("CLIENT_PROJECT", [{ ...valid[0], source: " " }])).toEqual([]);
    expect(publishableOutcomes("CLIENT_PROJECT", "not a list")).toEqual([]);
    expect(publishableOutcomes("CLIENT_PROJECT", null)).toEqual([]);
  });
});

describe("toParagraphs", () => {
  it("splits on blank lines and trims", () => {
    expect(toParagraphs("First line\ncontinues.\n\n  Second.  \r\n\r\n\n Third.")).toEqual([
      "First line\ncontinues.",
      "Second.",
      "Third.",
    ]);
    expect(toParagraphs(null)).toEqual([]);
    expect(toParagraphs("  \n\n ")).toEqual([]);
  });
});

describe("slugSchema", () => {
  it("accepts lowercase hyphenated slugs only", () => {
    expect(slugSchema.safeParse("ecommerce-modernization").success).toBe(true);
    for (const bad of ["", "Upper", "two--hyphens", "-start", "end-", "spaces here", "../etc", "مشروع", "a".repeat(121)]) {
      expect(slugSchema.safeParse(bad).success, bad).toBe(false);
    }
  });
});
