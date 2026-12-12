import { expect, test } from "@playwright/test";

/**
 * Our Work and Insights (content module). Needs the seeded database (pnpm db:seed):
 * three concept projects, no articles.
 */
test.describe("Our Work", () => {
  test("lists the concept projects, each visibly labeled", async ({ page }) => {
    await page.goto("/en/work");
    const cards = page.getByRole("main").getByRole("article");
    await expect(cards).toHaveCount(3);
    for (const card of await cards.all()) {
      await expect(card.getByText("Concept project")).toBeVisible();
    }
  });

  test("a concept project says it is not client work and shows no results", async ({ page }) => {
    await page.goto("/ar/work/service-business-website");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("موقع لشركة خدمية");
    await expect(page.getByText("مشروع تجريبي", { exact: true })).toBeVisible();
    await expect(page.getByText("وليس عملاً لعميل حقيقي").first()).toBeVisible();
    await expect(page.getByRole("heading", { name: "نتائج مقاسة" })).toHaveCount(0);
  });

  test("the homepage shows the selected work", async ({ page }) => {
    await page.goto("/en");
    const work = page.getByRole("region", { name: "Selected work" });
    await expect(work.getByRole("article")).toHaveCount(3);
    await work.getByRole("link", { name: "Learn more about Corporate website redesign" }).click();
    await expect(page).toHaveURL(/\/en\/work\/corporate-website-redesign$/);
  });

  test("unknown or malformed project slugs are 404", async ({ page }) => {
    for (const path of ["/en/work/does-not-exist", "/en/work/Not..A..Slug"]) {
      const response = await page.goto(path);
      expect(response?.status(), path).toBe(404);
    }
  });
});

test.describe("Insights", () => {
  test("shows an empty state instead of invented articles", async ({ page }) => {
    await page.goto("/en/insights");
    await expect(page.getByText("No articles are published yet.")).toBeVisible();
    await expect(page.getByRole("main").getByRole("article")).toHaveCount(0);
  });
});

test.describe("Fixed pages", () => {
  test("service and solution links from the homepage lead to their pages", async ({ page }) => {
    await page.goto("/en");
    await page.getByRole("link", { name: "Learn more about Website Modernization" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Website Modernization");
    await page.goto("/ar");
    await page.getByRole("link", { name: "اعرف المزيد عن المتاجر الإلكترونية" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("المتاجر الإلكترونية");
  });

  test("legal pages say they are drafts awaiting legal review", async ({ page }) => {
    await page.goto("/en/terms");
    await expect(page.getByRole("note")).toContainText("Draft for review");
  });

  test("unknown service and solution pages are 404", async ({ page }) => {
    expect((await page.goto("/en/services/unknown"))?.status()).toBe(404);
    expect((await page.goto("/ar/solutions/unknown"))?.status()).toBe(404);
  });
});
