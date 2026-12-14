import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const baseEnv = {
  APP_ENV: "local",
  SITE_URL: "https://keeptrack.example",
  DATABASE_URL: "postgresql://u:p@localhost:5432/db",
  REDIS_URL: "redis://localhost:6379/0",
  ASSESSMENT_SERVICE_URL: "http://localhost:8000",
  ASSESSMENT_SERVICE_TOKEN: "a".repeat(32),
  ASSESSMENT_CALLBACK_SECRET: "b".repeat(32),
  BETTER_AUTH_SECRET: "s".repeat(32),
  SMTP_URL: "smtp://mail.example:587",
  LEAD_NOTIFICATION_TO: "team@keeptrack.example",
  TURNSTILE_SITE_KEY: "site",
  TURNSTILE_SECRET_KEY: "secret",
};

async function loadSeo(env: Record<string, string> = {}) {
  vi.resetModules();
  for (const [key, value] of Object.entries({ ...baseEnv, ...env })) vi.stubEnv(key, value);
  return import("./seo");
}

beforeEach(() => vi.unstubAllEnvs());
afterEach(() => vi.unstubAllEnvs());

describe("absoluteUrl", () => {
  it("prefixes the locale and drops the path of the homepage", async () => {
    const { absoluteUrl } = await loadSeo();
    expect(absoluteUrl("en", "/")).toBe("https://keeptrack.example/en");
    expect(absoluteUrl("ar", "/services/website-modernization")).toBe(
      "https://keeptrack.example/ar/services/website-modernization",
    );
  });
});

describe("languageAlternates", () => {
  it("lists every language and points x-default to English", async () => {
    const { languageAlternates, samePathEverywhere } = await loadSeo();
    expect(languageAlternates(samePathEverywhere("/about"))).toEqual({
      en: "https://keeptrack.example/en/about",
      ar: "https://keeptrack.example/ar/about",
      "x-default": "https://keeptrack.example/en/about",
    });
  });

  it("leaves out languages without a translation", async () => {
    const { languageAlternates } = await loadSeo();
    expect(languageAlternates({ ar: "/insights/maqal" })).toEqual({
      ar: "https://keeptrack.example/ar/insights/maqal",
      "x-default": "https://keeptrack.example/ar/insights/maqal",
    });
  });
});

describe("pageMetadata", () => {
  it("sets canonical, hreflang and Open Graph for the current language", async () => {
    const { pageMetadata, samePathEverywhere } = await loadSeo();
    const metadata = pageMetadata({ locale: "ar", paths: samePathEverywhere("/work"), title: "أعمالنا", description: "d" });
    expect(metadata.alternates?.canonical).toBe("https://keeptrack.example/ar/work");
    expect(metadata.openGraph).toMatchObject({ url: "https://keeptrack.example/ar/work", locale: "ar_AR" });
    expect(metadata.title).toBe("أعمالنا");
  });
});

describe("isIndexable", () => {
  it("indexes production only", async () => {
    expect((await loadSeo({ APP_ENV: "production", ASSESSMENT_CALLBACK_SECRET: "c".repeat(32), ANTHROPIC_API_KEY: "test-key" })).isIndexable()).toBe(true);
    expect((await loadSeo({ APP_ENV: "staging", ASSESSMENT_CALLBACK_SECRET: "c".repeat(32), ANTHROPIC_API_KEY: "test-key" })).isIndexable()).toBe(false);
    expect((await loadSeo()).isIndexable()).toBe(false);
  });
});
