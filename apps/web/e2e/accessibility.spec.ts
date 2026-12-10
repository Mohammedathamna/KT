import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

/**
 * Automated accessibility check (milestone M1 exit criterion).
 * Fails on "serious" and "critical" violations of WCAG 2.2 A/AA rules.
 */
const pages = ["/en", "/ar", "/en/design-system", "/ar/design-system", "/en/does-not-exist", "/ar/does-not-exist"];

for (const path of pages) {
  test(`no serious accessibility issues on ${path}`, async ({ page }) => {
    await page.goto(path);
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();

    const blocking = results.violations.filter((violation) => violation.impact === "serious" || violation.impact === "critical");
    expect(
      blocking.map((violation) => `${violation.id}: ${violation.help} (${violation.nodes.map((node) => node.target.join(" ")).join(", ")})`),
    ).toEqual([]);
  });
}

test("no serious accessibility issues in the open mobile menu", async ({ page, isMobile }) => {
  test.skip(!isMobile, "The menu button is shown on small screens only.");
  for (const [path, label] of [
    ["/en", "Open menu"],
    ["/ar", "فتح القائمة"],
  ] as const) {
    await page.goto(path);
    await page.getByRole("button", { name: label }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    const results = await new AxeBuilder({ page }).include("[role=dialog]").withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
    const blocking = results.violations.filter((violation) => violation.impact === "serious" || violation.impact === "critical");
    expect(blocking.map((violation) => violation.id), path).toEqual([]);
  }
});
