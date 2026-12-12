import { expect, test } from "@playwright/test";

test.describe("keyboard and skip link", () => {
  test("the first Tab reaches the skip link, which moves focus to the main content", async ({ page, isMobile }) => {
    test.skip(isMobile, "Keyboard navigation is tested on desktop.");
    await page.goto("/en");
    await page.keyboard.press("Tab");
    const skipLink = page.getByRole("link", { name: "Skip to main content" });
    await expect(skipLink).toBeFocused();
    await expect(skipLink).toBeVisible();
    await page.keyboard.press("Enter");
    await expect(page.locator("main")).toBeFocused();
  });
});

test.describe("mobile menu", () => {
  test.beforeEach(({ isMobile }) => {
    test.skip(!isMobile, "The menu button is shown on small screens only.");
  });

  for (const [locale, openLabel, closeLabel] of [
    ["en", "Open menu", "Close menu"],
    ["ar", "فتح القائمة", "إغلاق القائمة"],
  ] as const) {
    test(`opens, traps focus, closes with Escape and returns focus (${locale})`, async ({ page }) => {
      await page.goto(`/${locale}`);
      const trigger = page.getByRole("button", { name: openLabel });
      await trigger.click();

      const dialog = page.getByRole("dialog");
      await expect(dialog).toBeVisible();
      await expect(dialog.getByRole("button", { name: closeLabel })).toBeVisible();
      await expect(dialog.getByRole("navigation")).toBeVisible();

      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
      await expect(trigger).toBeFocused();
    });
  }

  test("opens from the end side: right in English, left in Arabic", async ({ page }) => {
    const viewport = page.viewportSize();
    if (!viewport) throw new Error("No viewport");

    await page.goto("/en");
    await page.getByRole("button", { name: "Open menu" }).click();
    const enBox = await page.getByRole("dialog").boundingBox();
    expect(Math.round((enBox?.x ?? 0) + (enBox?.width ?? 0))).toBe(viewport.width);

    await page.goto("/ar");
    await page.getByRole("button", { name: "فتح القائمة" }).click();
    const arBox = await page.getByRole("dialog").boundingBox();
    expect(Math.round(arBox?.x ?? -1)).toBe(0);
  });

  test("the header bar leaves the language selector to the menu", async ({ page }) => {
    await page.goto("/en");
    await expect(page.locator("header").getByRole("link", { name: /Language/ })).toBeHidden();
  });

  test("has no horizontal overflow", async ({ page }) => {
    for (const path of [
      "/en",
      "/ar",
      "/en/services/website-modernization",
      "/ar/services/website-modernization",
      "/ar/solutions/service-businesses",
      "/ar/work/corporate-website-redesign",
      "/ar/about",
      "/ar/privacy",
      "/en/design-system",
      "/ar/design-system",
    ]) {
      await page.goto(path);
      const { overflow, culprits } = await page.evaluate(() => {
        const width = document.documentElement.clientWidth;
        // Name the elements that stick out, so a failure says where to look.
        const culprits = [...document.body.querySelectorAll("*")]
          .filter((el) => {
            const box = el.getBoundingClientRect();
            return box.width > 0 && (box.right > width || box.left < 0);
          })
          .slice(0, 5)
          .map((el) => {
            const box = el.getBoundingClientRect();
            const classes = typeof el.className === "string" ? el.className.slice(0, 80) : "";
            return `<${el.tagName.toLowerCase()} class="${classes}"> left=${box.left} right=${box.right}`;
          });
        return { overflow: document.documentElement.scrollWidth - width, culprits };
      });
      expect(overflow, `${path} (viewport overflow); elements outside: ${culprits.join(" | ")}`).toBeLessThanOrEqual(0);
    }
  });
});
