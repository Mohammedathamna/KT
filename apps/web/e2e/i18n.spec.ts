import { expect, test } from "@playwright/test";

test.describe("locale routing (decision 0005)", () => {
  for (const [acceptLanguage, expected] of [
    ["ar-JO,ar;q=0.9,en;q=0.8", "/ar"],
    ["en-US,en;q=0.9", "/en"],
    ["fr-FR,fr;q=0.9", "/en"],
  ] as const) {
    test(`"/" with Accept-Language ${acceptLanguage} redirects to ${expected}`, async ({ request }) => {
      const response = await request.get("/", { headers: { "Accept-Language": acceptLanguage }, maxRedirects: 0 });
      expect(response.status()).toBeGreaterThanOrEqual(300);
      expect(response.status()).toBeLessThan(400);
      expect(new URL(response.headers()["location"] ?? "", "http://x").pathname).toBe(expected);
    });
  }

  test("a remembered choice wins over the browser language", async ({ request }) => {
    const response = await request.get("/", {
      headers: { "Accept-Language": "en-US,en;q=0.9", Cookie: "NEXT_LOCALE=ar" },
      maxRedirects: 0,
    });
    expect(new URL(response.headers()["location"] ?? "", "http://x").pathname).toBe("/ar");
  });

  test("API routes are not localized", async ({ request }) => {
    const response = await request.get("/api/health", { maxRedirects: 0 });
    expect(response.status()).toBe(200);
    expect(await response.json()).toEqual({ status: "ok" });
  });

  test("English page is left to right", async ({ page }) => {
    await page.goto("/en");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  });

  test("Arabic page is right to left", async ({ page }) => {
    await page.goto("/ar");
    await expect(page.locator("html")).toHaveAttribute("lang", "ar");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.getByRole("link", { name: "ابدأ الآن" }).first()).toBeVisible();
  });

  test("unknown pages show the localized 404", async ({ page }) => {
    const response = await page.goto("/ar/does-not-exist");
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("الصفحة غير موجودة");
  });
});

test.describe("language selector", () => {
  test("switches to Arabic on the same page and remembers the choice", async ({ page, context, isMobile }) => {
    test.skip(isMobile, "On small screens the selector is inside the menu (covered in navigation.spec.ts).");
    await page.goto("/en/design-system");
    await page.getByRole("banner").getByRole("link", { name: /Language/ }).click();

    await expect(page).toHaveURL(/\/ar\/design-system$/);
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    const cookies = await context.cookies();
    expect(cookies.find((cookie) => cookie.name === "NEXT_LOCALE")?.value).toBe("ar");
  });
});
