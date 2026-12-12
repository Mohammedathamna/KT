import { expect, test } from "@playwright/test";

/** SEO and security headers of the public website (milestone M2). */
test.describe("SEO", () => {
  test("pages have a canonical URL and hreflang alternates for both languages", async ({ page }) => {
    await page.goto("/ar/services/technical-excellence");
    const canonical = await page.locator('link[rel="canonical"]').getAttribute("href");
    expect(new URL(canonical ?? "").pathname).toBe("/ar/services/technical-excellence");

    const alternates = await page.locator('link[rel="alternate"][hreflang]').evaluateAll((links) =>
      Object.fromEntries(links.map((link) => [link.getAttribute("hreflang"), new URL(link.getAttribute("href") ?? "").pathname])),
    );
    expect(alternates).toEqual({
      en: "/en/services/technical-excellence",
      ar: "/ar/services/technical-excellence",
      "x-default": "/en/services/technical-excellence",
    });
  });

  test("each page has its own localized title and description", async ({ page }) => {
    await page.goto("/en/about");
    await expect(page).toHaveTitle("About | Keep Track");
    await page.goto("/ar/about");
    await expect(page).toHaveTitle("من نحن | Keep Track");
    expect(await page.locator('meta[name="description"]').getAttribute("content")).toContain("Keep Track");
  });

  test("outside production nothing is indexed", async ({ page, request }) => {
    await page.goto("/en");
    expect(await page.locator('meta[name="robots"]').getAttribute("content")).toContain("noindex");
    const robots = await (await request.get("/robots.txt")).text();
    expect(robots).toMatch(/Disallow: \/\s*$/m);
  });

  test("sitemap.xml lists every fixed page and published project in both languages", async ({ request }) => {
    const response = await request.get("/sitemap.xml");
    expect(response.status()).toBe(200);
    const xml = await response.text();
    for (const path of ["/en", "/ar/services/continuous-optimization", "/en/solutions/ecommerce", "/ar/privacy", "/en/work/ecommerce-modernization"]) {
      expect(xml).toContain(`${path}</loc>`);
    }
    expect(xml).toContain('hreflang="x-default"');
  });

  test("the homepage describes the organization with structured data", async ({ page }) => {
    await page.goto("/en");
    const blocks = await page.locator('script[type="application/ld+json"]').allTextContents();
    const types = blocks.map((block) => (JSON.parse(block) as { "@type": string })["@type"]);
    expect(types).toEqual(expect.arrayContaining(["Organization", "WebSite"]));
  });
});

test.describe("Content-Security-Policy", () => {
  test("pages send a nonce-based policy and run without violations", async ({ page }) => {
    const violations: string[] = [];
    page.on("console", (message) => {
      if (message.type() === "error" && /Content Security Policy/i.test(message.text())) violations.push(message.text());
    });

    const response = await page.goto("/ar");
    const policy = response?.headers()["content-security-policy"] ?? "";
    expect(policy).toMatch(/script-src 'self' 'nonce-[^']+' 'strict-dynamic'/);
    expect(policy).toContain("frame-ancestors 'none'");
    expect(policy).not.toContain("unsafe-eval");

    // Client-side behavior still works under the policy: the language switch is a client navigation.
    await page.goto("/en/services");
    await expect(page.locator("h1")).toBeVisible();
    expect(violations).toEqual([]);
  });

  test("every request gets a fresh nonce", async ({ request }) => {
    const nonceOf = async () => /'nonce-([^']+)'/.exec((await request.get("/en")).headers()["content-security-policy"] ?? "")?.[1];
    const [first, second] = [await nonceOf(), await nonceOf()];
    expect(first).toBeTruthy();
    expect(first).not.toBe(second);
  });
});
