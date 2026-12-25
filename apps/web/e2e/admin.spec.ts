import { createHmac } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { type Browser, expect as baseExpect, type Page, test } from "@playwright/test";
import { totpCode } from "./fixtures/totp";
import { e2eUsers } from "./fixtures/users";

/**
 * Milestone M3 exit criteria (decision 0011): a form submission appears in the admin; every
 * status change is recorded; a user without a platform role cannot open /admin.
 * Milestone M4 (decision 0012): an assessment request appears in the admin, and a signed result
 * from the assessment service reaches the visitor's page.
 * Decision 0017: the lead exists only once the visitor asks for the full report.
 * Milestone M6 (decision 0015): the full path from the form submission to an active project.
 * One admin account with real two-factor setup, so these tests run in order, on desktop only
 * (playwright.config.ts).
 * Each browser context gets its own address (x-forwarded-for) so rate limits never trip.
 */
test.describe.configure({ mode: "serial" });

const runId = Date.now().toString(36);
/**
 * Every step here is a server action (password hashing with argon2id, database writes):
 * slower than page loads while the rest of the suite runs in parallel.
 */
const expect = baseExpect.configure({ timeout: 20_000 });
let addressCounter = 0;

async function newPage(browser: Browser): Promise<Page> {
  addressCounter += 1;
  const context = await browser.newContext({
    extraHTTPHeaders: { "x-forwarded-for": `198.51.100.${(Date.now() + addressCounter) % 250}` },
  });
  return context.newPage();
}

async function expectNoSeriousAxeIssues(page: Page) {
  // Next.js streams the page title after the body; scan only once it has arrived.
  await expect(page).toHaveTitle(/\S/);
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  const serious = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
}

async function signIn(page: Page, user: { email: string; password: string }) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(user.email);
  await page.getByLabel("Password").fill(user.password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

test("signed-out visitors are sent to the sign-in page, which is not indexed", async ({ browser }) => {
  const page = await newPage(browser);
  const response = await page.goto("/admin/leads");
  await expect(page).toHaveURL(/\/login$/);
  expect(response?.headers()["x-robots-tag"]).toContain("noindex");
  await expectNoSeriousAxeIssues(page);
});

test("an unknown report link explains that it does not work and is not indexed", async ({ browser }) => {
  const page = await newPage(browser);
  const response = await page.goto(`/ar/reports/${"A".repeat(43)}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("رابط التقرير هذا لا يعمل");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  expect(response?.status()).toBe(200);
  await expectNoSeriousAxeIssues(page);
});

test("a user without a platform role cannot open the admin", async ({ browser }) => {
  const page = await newPage(browser);
  await signIn(page, e2eUsers.customer);
  await expect(page.getByRole("main").getByRole("alert")).toContainText("cannot use the admin");
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/login/);
});

test("a contact form submission appears in the admin and status changes are recorded", async ({ browser }) => {
  // The whole journey in one test: two sign-ins and the accessibility scans.
  test.setTimeout(240_000);
  const visitorName = `E2E Visitor ${runId}`;
  const assessmentVisitorName = `E2E Assessment ${runId}`;

  // 1. A visitor sends the form.
  const visitor = await newPage(browser);
  await visitor.goto("/en/contact");
  await visitor.getByLabel("Your name").fill(visitorName);
  await visitor.getByLabel("Business email").fill(`visitor-${runId}@example.com`);
  await visitor.getByLabel("How can we help?").fill("We need a faster website for our customers on mobile.");
  await visitor.getByRole("checkbox").check();
  await visitor.getByRole("button", { name: "Send" }).click();
  await expect(visitor.getByRole("status")).toContainText("Thank you");

  // 1b. A visitor requests a website assessment and lands on the private status page.
  const assessmentVisitor = await newPage(browser);
  await assessmentVisitor.goto("/en/assessment");
  await expectNoSeriousAxeIssues(assessmentVisitor);
  await assessmentVisitor.getByLabel("Website address").fill("www.example.com");
  await assessmentVisitor.getByLabel("Country").fill("Jordan");
  // Website first: no contact details before the results (decision 0017).
  await expect(assessmentVisitor.locator('input[name="email"], input[name="name"], input[type="checkbox"]')).toHaveCount(0);
  await assessmentVisitor.getByRole("button", { name: "Start the assessment" }).click();
  await expect(assessmentVisitor).toHaveURL(/\/en\/assessment\/[A-Za-z0-9_-]{24}$/);
  await expect(assessmentVisitor.getByRole("heading", { name: /www\.example\.com/ }).first()).toBeVisible();
  await expectNoSeriousAxeIssues(assessmentVisitor);
  const statusPage = assessmentVisitor.url();

  // 2. The admin signs in and sets up two-factor authentication (mandatory for the team).
  const admin = await newPage(browser);
  await signIn(admin, e2eUsers.admin);
  await expect(admin).toHaveURL(/\/admin\/two-factor-setup$/);
  await expectNoSeriousAxeIssues(admin);
  await admin.getByLabel("Password").fill(e2eUsers.admin.password);
  await admin.getByRole("button", { name: "Continue" }).click();
  const secret = (await admin.locator("main code").textContent())?.trim() ?? "";
  expect(secret).toMatch(/^[A-Z2-7]+=*$/);
  await expectNoSeriousAxeIssues(admin);
  await admin.getByLabel("Code", { exact: true }).fill(totpCode(secret));
  await admin.getByRole("button", { name: "Turn on" }).click();

  // 3. The admin starts on the overview (decision 0015); the lead is in the list.
  await expect(admin).toHaveURL(/\/admin$/);
  await expect(admin.getByRole("heading", { level: 1, name: "Overview" })).toBeVisible();
  await expectNoSeriousAxeIssues(admin);
  await admin.goto("/admin/leads");
  await admin.getByLabel("Search").fill(visitorName);
  await admin.getByRole("button", { name: "Apply" }).click();
  await expect(admin.getByRole("link", { name: visitorName })).toBeVisible();
  await expectNoSeriousAxeIssues(admin);

  // 4. A status change shows in the lead's history.
  await admin.getByRole("link", { name: visitorName }).click();
  await expect(admin.getByRole("heading", { level: 1, name: visitorName })).toBeVisible();
  await expectNoSeriousAxeIssues(admin);
  await admin.getByRole("combobox", { name: "Status", exact: true }).selectOption("CONTACTED");
  await admin.getByRole("button", { name: "Save status" }).click();
  await expect(admin.getByText("Status changed from New to Contacted")).toBeVisible();

  // 4b. The assessment is in the admin. A signed result arrives as the assessment service
  // would send it (CI runs no assessment service; locally a real result may arrive first,
  // and a repeated delivery changes nothing).
  await admin.goto("/admin/assessments");
  await expectNoSeriousAxeIssues(admin);
  const row = admin.getByRole("row", { name: /www\.example\.com.*Report not requested/ }).first(); // Newest first.
  await row.getByRole("link", { name: "www.example.com" }).click();
  await expect(admin).toHaveURL(/\/admin\/assessments\/[0-9a-f-]{36}$/);
  const assessmentId = admin.url().split("/").at(-1) ?? "";
  await expectNoSeriousAxeIssues(admin);

  const body = JSON.stringify(signedResult(assessmentId));
  const forged = await admin.request.post(`/api/internal/assessments/${assessmentId}/result`, {
    headers: { "content-type": "application/json", "x-kt-timestamp": String(Math.floor(Date.now() / 1000)), "x-kt-signature": "v1=00" },
    data: body,
  });
  expect(forged.status()).toBe(401);
  for (let delivery = 0; delivery < 2; delivery += 1) {
    const response = await admin.request.post(`/api/internal/assessments/${assessmentId}/result`, { headers: signatureHeaders(body), data: body });
    expect(response.status()).toBe(200);
  }

  await assessmentVisitor.goto(statusPage);
  await expect(assessmentVisitor.getByRole("heading", { name: /Overall score for/ })).toBeVisible();
  await expect(assessmentVisitor.getByRole("heading", { name: "Get the full report" })).toBeVisible();
  await expectNoSeriousAxeIssues(assessmentVisitor);

  // The visitor asks for the report: only now is there a lead (decision 0017).
  const sendReport = assessmentVisitor.getByRole("button", { name: "Send me the full report" });
  await assessmentVisitor.getByLabel("Your name").fill(assessmentVisitorName);
  await assessmentVisitor.getByLabel("Business email").fill("not-an-email");
  await sendReport.click();
  await expect(assessmentVisitor.getByText("Enter a valid email address.")).toBeVisible();
  await expect(assessmentVisitor.getByLabel("Your name")).toHaveValue(assessmentVisitorName);
  await expectNoSeriousAxeIssues(assessmentVisitor);
  // A second tab with the same form still open: its request must not create a second lead.
  const secondTab = await assessmentVisitor.context().newPage();
  await secondTab.goto(statusPage);
  for (const tab of [assessmentVisitor, secondTab]) {
    await tab.getByLabel("Your name").fill(assessmentVisitorName);
    await tab.getByLabel("Business email").fill(`assessment-${runId}@example.com`);
    await tab.getByRole("checkbox").check();
  }
  await Promise.all([assessmentVisitor, secondTab].map((tab) => tab.getByRole("button", { name: "Send me the full report" }).click()));
  for (const tab of [assessmentVisitor, secondTab]) await expect(tab.getByRole("heading", { name: "Your full report is on its way" })).toBeVisible();
  await expect(sendReport).toHaveCount(0);
  await expectNoSeriousAxeIssues(assessmentVisitor);
  await secondTab.close();

  // The measurement time is in each visitor's time zone; without JavaScript it is labelled UTC.
  for (const timezoneId of ["Asia/Tokyo", "America/New_York"]) {
    const context = await browser.newContext({ timezoneId });
    const visitor = await context.newPage();
    await visitor.goto(statusPage);
    const measured = visitor.locator("main time");
    const iso = (await measured.getAttribute("datetime")) ?? "";
    const clock = new Intl.DateTimeFormat("en", { hour: "numeric", minute: "2-digit", hourCycle: "h12", timeZone: timezoneId }).format(new Date(iso));
    await expect(measured).toContainText(new RegExp(clock.replace(/\s/g, "\\s")));
    await expect(measured).not.toContainText("UTC");
    await context.close();
  }
  const withoutScript = await browser.newContext({ javaScriptEnabled: false });
  const plainPage = await withoutScript.newPage();
  await plainPage.goto(statusPage);
  await expect(plainPage.locator("main time")).toContainText("UTC");
  await withoutScript.close();

  // The admin shows moments in the reader's time zone too, on the list and on the detail page, in both languages.
  const session = await admin.context().storageState();
  for (const [timezoneId, locale] of [["Asia/Tokyo", "en"], ["America/New_York", "ar"]] as const) {
    const context = await browser.newContext({ timezoneId, storageState: session });
    await context.addCookies([{ name: "NEXT_LOCALE", value: locale, url: new URL(admin.url()).origin }]);
    const reader = await context.newPage();
    for (const path of ["/admin/assessments", `/admin/assessments/${assessmentId}`]) {
      await reader.goto(path);
      const moment = reader.locator("main time").first();
      const iso = (await moment.getAttribute("datetime")) ?? "";
      const local = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone: timezoneId }).format(new Date(iso));
      await expect(moment).toHaveText(new RegExp(`^${local.replace(/\s/g, "\\s")}$`));
      await expect(reader.locator("main")).not.toContainText("UTC");
    }
    await context.close();
  }

  // 4c. Reports are listed for review (CI runs no worker, so this one may not be written yet).
  await admin.goto("/admin/reports");
  await expect(admin.getByRole("heading", { level: 1, name: "Reports" })).toBeVisible();
  await expectNoSeriousAxeIssues(admin);

  await admin.goto("/admin/leads");
  await admin.getByLabel("Search").fill(assessmentVisitorName);
  await admin.getByRole("button", { name: "Apply" }).click();
  await expect(admin.getByRole("link", { name: assessmentVisitorName })).toHaveCount(1);
  await admin.getByRole("link", { name: assessmentVisitorName }).click();
  await expect(admin.locator("h1 + p")).toHaveText("Assessment completed");

  // 4d. Content management (decision 0014): publish an article, see it, archive it.
  const slug = `e2e-article-${runId}`;
  await admin.goto("/admin/content/insights/new");
  await expectNoSeriousAxeIssues(admin);
  const english = admin.getByRole("group", { name: "English" });
  await english.getByLabel("Address (slug)").fill(slug);
  await english.getByLabel("Title", { exact: true }).fill(`E2E article ${runId}`);
  await english.getByLabel("Summary").fill("A short article written by the end-to-end test.");
  await english.getByLabel("Text").fill("First paragraph.\n\nSecond paragraph.");
  await admin.getByLabel("Status").selectOption("PUBLISHED");
  await admin.getByRole("button", { name: "Save" }).click();
  await expect(admin).toHaveURL(/\/admin\/content\/insights\/[0-9a-f-]{36}$/);
  const reader = await newPage(browser);
  await reader.goto(`/en/insights/${slug}`);
  await expect(reader.getByRole("heading", { level: 1 })).toHaveText(`E2E article ${runId}`);
  await admin.getByLabel("Status").selectOption("ARCHIVED");
  await admin.getByRole("button", { name: "Save" }).click();
  await expect(admin.getByRole("main").getByText("Saved.")).toBeVisible();
  expect((await reader.goto(`/en/insights/${slug}`))?.status()).toBe(404);
  await admin.goto("/admin/content/services/websiteAssessment");
  await expect(admin.getByRole("group", { name: "Arabic" }).getByLabel("Title", { exact: true })).not.toHaveValue("");
  await expectNoSeriousAxeIssues(admin);

  // 4e. Proposal, conversion and project (decision 0015): from the contact form lead to an active project.
  await admin.goto("/admin/leads");
  await admin.getByLabel("Search").fill(visitorName);
  await admin.getByRole("button", { name: "Apply" }).click();
  await admin.getByRole("link", { name: visitorName }).click();
  await admin.getByRole("link", { name: "New proposal" }).click();
  await expect(admin.getByRole("heading", { level: 1, name: "New proposal" })).toBeVisible();
  await expectNoSeriousAxeIssues(admin);
  await admin.getByLabel("Title", { exact: true }).fill(`E2E proposal ${runId}`);
  await admin.getByLabel("Language of the proposal").selectOption("ar");
  await admin.getByLabel("Summary").fill("A faster website on mobile.");
  await admin.getByLabel("Scope of work").fill("Design\nBuild\nLaunch");
  await admin.getByLabel("Total amount").fill("2500.250");
  await admin.getByLabel("Currency").selectOption("JOD");
  await admin.getByRole("button", { name: "Create proposal" }).click();
  await expect(admin).toHaveURL(/\/admin\/proposals\/[0-9a-f-]{36}$/);
  // The printable document is in the proposal's own language.
  await expect(admin.locator('article[lang="ar"]')).toContainText("نطاق العمل");
  await expectNoSeriousAxeIssues(admin);
  await admin.getByRole("button", { name: "Mark as sent" }).click();
  await expect(admin.getByRole("button", { name: "Mark as accepted" })).toBeVisible();
  await admin.getByRole("button", { name: "Mark as accepted" }).click();
  await expect(admin.getByText("No further status changes.")).toBeVisible();
  await admin.getByRole("link", { name: "Back to the lead" }).click();
  await expect(admin.locator("h1 + p")).toHaveText("Won");
  await expect(admin.getByText("Status changed from Proposal sent to Won")).toBeVisible();
  await admin.getByLabel("Country code (optional)").fill("JO");
  await admin.getByRole("button", { name: "Convert to customer" }).click();
  await expect(admin.getByText(/Converted to the customer organization/)).toBeVisible();
  await expectNoSeriousAxeIssues(admin);
  await admin.getByLabel("Project name").fill(`E2E project ${runId}`);
  await admin.getByRole("button", { name: "Start project" }).click();
  await expect(admin).toHaveURL(/\/admin\/projects\/[0-9a-f-]{36}$/);
  await expect(admin.getByRole("link", { name: `E2E proposal ${runId}` })).toBeVisible();
  await admin.getByRole("textbox", { name: "Milestone", exact: true }).fill("Design");
  await admin.getByRole("button", { name: "Add milestone" }).click();
  await expect(admin.getByRole("combobox", { name: "Status of Design" })).toBeVisible();
  await admin.getByRole("textbox", { name: "Task", exact: true }).fill("Wireframes");
  await admin.getByRole("combobox", { name: "Milestone", exact: true }).selectOption({ label: "Design" });
  await admin.getByRole("button", { name: "Add task" }).click();
  await expect(admin.getByRole("combobox", { name: "Status of Wireframes" })).toBeVisible();
  await admin.getByRole("textbox", { name: "Title", exact: true }).fill("Designs");
  await admin.getByRole("textbox", { name: "Link" }).fill("https://example.com/designs");
  await admin.getByRole("button", { name: "Add deliverable" }).click();
  await expect(admin.getByRole("link", { name: /^Designs/ })).toHaveAttribute("rel", "noopener noreferrer");
  await admin.getByRole("combobox", { name: "Status", exact: true }).selectOption("IN_PROGRESS");
  await admin.getByRole("button", { name: "Save", exact: true }).click();
  await expect(admin.getByRole("main").getByText("Saved.")).toBeVisible();
  await expectNoSeriousAxeIssues(admin);
  await admin.goto("/admin");
  await expect(admin.getByRole("link", { name: `E2E project ${runId}` })).toBeVisible();
  await admin.goto("/admin/projects");
  await expect(admin.getByRole("link", { name: `E2E project ${runId}` })).toBeVisible();
  await expectNoSeriousAxeIssues(admin);

  // 4f. Host opt-out list (SECURITY.md section 4): the team adds a website; a request for one of
  // its subdomains is then refused, here in Arabic.
  const optOutHost = `e2e-optout-${runId}.com`;
  await admin.goto("/admin/assessments");
  await admin.getByRole("link", { name: "Websites not to assess" }).click();
  await expect(admin.getByRole("heading", { level: 1, name: "Websites not to assess" })).toBeVisible();
  await admin.getByLabel("Website address or domain").fill(`https://www.${optOutHost}/contact`);
  await admin.getByRole("button", { name: "Add to the list" }).click();
  await expect(admin.getByRole("status")).toContainText(`${optOutHost} was added`);
  await expect(admin.getByRole("button", { name: `Remove ${optOutHost} from the list` })).toBeVisible();
  await expectNoSeriousAxeIssues(admin);

  const optedOutVisitor = await newPage(browser);
  await optedOutVisitor.goto("/ar/assessment");
  await optedOutVisitor.locator('input[name="url"]').fill(`shop.${optOutHost}`);
  await optedOutVisitor.locator('input[name="country"]').fill("الأردن");
  await optedOutVisitor.getByRole("button", { name: "ابدأ الفحص" }).click();
  await expect(optedOutVisitor.getByText("طلب صاحب هذا الموقع ألا نفحصه.")).toBeVisible();
  await expect(optedOutVisitor).toHaveURL(/\/ar\/assessment$/);
  await expectNoSeriousAxeIssues(optedOutVisitor);

  await admin.getByRole("button", { name: `Remove ${optOutHost} from the list` }).click();
  await expect(admin.getByRole("button", { name: `Remove ${optOutHost} from the list` })).toHaveCount(0);

  // 5. Signing in again asks for the authenticator code.
  await admin.getByRole("button", { name: "Sign out" }).click();
  await expect(admin).toHaveURL(/\/login$/);
  await signIn(admin, e2eUsers.admin);
  await expect(admin).toHaveURL(/\/login\/two-factor$/);
  await expectNoSeriousAxeIssues(admin);
});

/** Signature headers of the assessment service's result callback (ARCHITECTURE.md 5.5). */
function signatureHeaders(body: string): Record<string, string> {
  // Same fallback as playwright.config.ts gives the server.
  const secret = process.env.ASSESSMENT_CALLBACK_SECRET ?? "e2e-callback-e2e-callback-e2e-callback";
  const timestamp = String(Math.floor(Date.now() / 1000));
  const signature = createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex");
  return { "content-type": "application/json", "x-kt-timestamp": timestamp, "x-kt-signature": `v1=${signature}` };
}

/** A small scored result in the shape of the contract's AssessmentResult. */
function signedResult(assessmentId: string) {
  const categories = ["PERFORMANCE", "SEO", "ACCESSIBILITY", "MOBILE", "TECHNICAL_QUALITY"].map((category, index) => ({
    category,
    score: 70 + index,
    weight: [25, 20, 20, 20, 15][index],
    status: "MEASURED",
  }));
  return {
    assessment_id: assessmentId,
    attempt: 1,
    status: "SCORED",
    input_url: "https://www.example.com/",
    final_url: "https://www.example.com/",
    engine_version: "e2e",
    scoring_version: "2026.1",
    measured_at: new Date().toISOString(),
    overall_score: 72,
    is_partial: false,
    categories,
    findings: [
      {
        code: "seo.missing_meta_description",
        category: "SEO",
        severity: "MEDIUM",
        title: { en: "Missing meta description", ar: "لا يوجد وصف للصفحة" },
        description: { en: "Search engines show their own excerpt.", ar: "تعرض محركات البحث مقتطفًا من اختيارها." },
        source: "html",
        evidence: {},
      },
    ],
    limitations: { checked: ["pagespeed", "html", "links", "technology", "security_headers"], unavailable: [], notes: [] },
    signals: { psi_errors: [] },
    artifacts: [],
  };
}
