import { describe, expect, it } from "vitest";
import { isActivePath, mainNav, serviceLinks, solutionLinks } from "./nav-items";

describe("isActivePath", () => {
  it("matches the page itself and pages below it", () => {
    expect(isActivePath("/services", "/services")).toBe(true);
    expect(isActivePath("/services/website-modernization", "/services")).toBe(true);
  });

  it("does not match a page that only shares a prefix", () => {
    expect(isActivePath("/services-extra", "/services")).toBe(false);
    expect(isActivePath("/", "/services")).toBe(false);
  });
});

describe("navigation targets", () => {
  it("are locale-free paths from the canonical sitemap", () => {
    for (const { href } of [...mainNav, ...serviceLinks, ...solutionLinks]) {
      expect(href).toMatch(/^\/[a-z-/]+$/);
      expect(href).not.toMatch(/^\/(en|ar)(\/|$)/);
    }
  });

  it("lists the four official services", () => {
    expect(serviceLinks).toHaveLength(4);
  });
});
