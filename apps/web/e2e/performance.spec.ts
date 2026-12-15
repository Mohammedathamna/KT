import { expect, test, type Page } from "@playwright/test";

/**
 * Performance budget for the public pages (M7, decision 0016): what a visitor downloads and
 * how stable the layout is. Measured on the production build in both languages.
 * Byte limits are compressed transfer sizes as the browser receives them.
 */
const budget = {
  scriptKb: 200,
  totalKb: 450,
  requests: 40,
  cls: 0.1,
  lcpMs: 2500,
};

const pages = ["/en", "/ar", "/en/services", "/ar/assessment", "/en/contact"];

async function measure(page: Page, path: string) {
  const session = await page.context().newCDPSession(page);
  await session.send("Network.enable");
  const sizes = new Map<string, { type: string; bytes: number }>();
  session.on("Network.responseReceived", (event) => {
    sizes.set(event.requestId, { type: event.type, bytes: 0 });
  });
  session.on("Network.loadingFinished", (event) => {
    const entry = sizes.get(event.requestId);
    if (entry) entry.bytes = event.encodedDataLength;
  });

  // A first request warms the server, so the numbers describe the page, not a cold start.
  await page.request.get(path);
  await page.goto(path, { waitUntil: "networkidle" });
  // Let layout settle, then read the vitals the browser recorded.
  await page.waitForTimeout(500);
  const vitals = await page.evaluate(
    () =>
      new Promise<{ lcp: number; cls: number }>((resolve) => {
        let lcp = 0;
        let cls = 0;
        new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) lcp = entry.startTime;
        }).observe({ type: "largest-contentful-paint", buffered: true });
        new PerformanceObserver((list) => {
          for (const entry of list.getEntries() as (PerformanceEntry & { value: number; hadRecentInput: boolean })[]) {
            if (!entry.hadRecentInput) cls += entry.value;
          }
        }).observe({ type: "layout-shift", buffered: true });
        setTimeout(() => resolve({ lcp, cls }), 100);
      }),
  );
  await session.detach();

  const all = [...sizes.values()];
  const kb = (bytes: number) => Math.round(bytes / 1024);
  return {
    scriptKb: kb(all.filter((r) => r.type === "Script").reduce((sum, r) => sum + r.bytes, 0)),
    totalKb: kb(all.reduce((sum, r) => sum + r.bytes, 0)),
    requests: all.length,
    cls: Math.round(vitals.cls * 1000) / 1000,
    lcpMs: Math.round(vitals.lcp),
  };
}

for (const path of pages) {
  test(`stays within the performance budget: ${path}`, async ({ page, browserName }, testInfo) => {
    test.skip(browserName !== "chromium", "measured with Chromium's DevTools protocol");
    const result = await measure(page, path);
    testInfo.annotations.push({ type: "performance", description: JSON.stringify(result) });
    console.log(`performance ${testInfo.project.name} ${path} ${JSON.stringify(result)}`);

    expect.soft(result.scriptKb, "JavaScript (KB, compressed)").toBeLessThanOrEqual(budget.scriptKb);
    expect.soft(result.totalKb, "everything (KB, compressed)").toBeLessThanOrEqual(budget.totalKb);
    expect.soft(result.requests, "requests").toBeLessThanOrEqual(budget.requests);
    expect.soft(result.cls, "cumulative layout shift").toBeLessThanOrEqual(budget.cls);
    expect.soft(result.lcpMs, "largest contentful paint (ms)").toBeLessThanOrEqual(budget.lcpMs);
  });
}
