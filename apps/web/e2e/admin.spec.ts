import AxeBuilder from "@axe-core/playwright";
import { type Browser, expect as baseExpect, type Page, test } from "@playwright/test";
import { totpCode } from "./fixtures/totp";
import { e2eUsers } from "./fixtures/users";

/**
 * Milestone M3 exit criteria (decision 0011): a form submission appears in the admin; every
 * status change is recorded; a user without a platform role cannot open /admin.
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

test("a user without a platform role cannot open the admin", async ({ browser }) => {
  const page = await newPage(browser);
  await signIn(page, e2eUsers.customer);
  await expect(page.getByRole("main").getByRole("alert")).toContainText("cannot use the admin");
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/login/);
});

test("a contact form submission appears in the admin and status changes are recorded", async ({ browser }) => {
  // The whole journey in one test: two sign-ins and five accessibility scans.
  test.setTimeout(120_000);
  const visitorName = `E2E Visitor ${runId}`;

  // 1. A visitor sends the form.
  const visitor = await newPage(browser);
  await visitor.goto("/en/contact");
  await visitor.getByLabel("Your name").fill(visitorName);
  await visitor.getByLabel("Business email").fill(`visitor-${runId}@example.com`);
  await visitor.getByLabel("How can we help?").fill("We need a faster website for our customers on mobile.");
  await visitor.getByRole("checkbox").check();
  await visitor.getByRole("button", { name: "Send" }).click();
  await expect(visitor.getByRole("status")).toContainText("Thank you");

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

  // 3. The lead is in the list.
  await expect(admin).toHaveURL(/\/admin\/leads$/);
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

  // 5. Signing in again asks for the authenticator code.
  await admin.getByRole("button", { name: "Sign out" }).click();
  await expect(admin).toHaveURL(/\/login$/);
  await signIn(admin, e2eUsers.admin);
  await expect(admin).toHaveURL(/\/login\/two-factor$/);
  await expectNoSeriousAxeIssues(admin);
});
