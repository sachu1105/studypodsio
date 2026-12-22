import { expect, test } from "@playwright/test";
import { expectNoHorizontalScroll, signIn, uniqueEmail } from "./helpers";
import { features } from "../src/lib/site";

// Notes, quick checks and the syllabus pages: only while they're switched on (src/lib/site.ts).
test.skip(!features.studyNotes, "Study notes are switched off");

const EXAM = "/exams/kerala-hc-assistant";
const TOPIC = `${EXAM}/indian-constitution-polity`;
const SHOTS = process.env.SHOTS_DIR;

test("public pages and signed-out gate", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Prepare calmly");
  await expectNoHorizontalScroll(page);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/01-home.png`, fullPage: true });

  await page.goto(EXAM);
  await expect(page.getByRole("heading", { name: "Syllabus" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Indian Constitution & Polity/ })).toBeVisible();
  await expectNoHorizontalScroll(page);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/02-syllabus.png`, fullPage: true });

  // Notes are public (search engines read them); practice needs sign-in.
  await page.goto(TOPIC);
  await expect(page.getByText("Making of the Constitution").first()).toBeVisible();
  await expect(page.locator("#practice").getByRole("link", { name: "Sign in to practise" })).toBeVisible();
  await expect(page.locator('script[type="application/ld+json"]').first()).toBeAttached();

  // The old tests hub now just points at the previous papers.
  await page.goto("/tests");
  await expect(page).toHaveURL(/\/pyq$/);
});

test("student journey: sign in, notes, quick check, progress, previous paper, results", async ({ page }) => {
  const email = uniqueEmail("student");
  await signIn(page, email, TOPIC);
  await expect(page).toHaveURL(TOPIC);

  // Notes render in accordion sections; first section open.
  await expect(page.getByText("Making of the Constitution").first()).toBeVisible();
  await expect(page.getByText("came into force on").first()).toBeVisible();
  await expectNoHorizontalScroll(page);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/03-topic.png`, fullPage: true });

  // Quick check: five questions picked from the topic, each answer checked straight away.
  const practice = page.locator("#practice");
  await expect(practice.getByRole("heading", { name: "Quick check" })).toBeVisible();
  await practice.getByRole("button", { name: "List" }).click();
  const items = practice.locator("li").filter({ has: page.getByRole("button", { name: /Option A:/ }) });
  await expect(items).toHaveCount(5);
  await items.nth(0).getByRole("button", { name: /Option A:/ }).click();
  await expect(items.nth(0).getByText(/Correct!|Not quite\. The answer is [A-D]\./)).toBeVisible();
  await items.nth(1).getByRole("button", { name: /Option B:/ }).click();
  await expect(items.nth(1).getByText(/Correct!|Not quite\. The answer is [A-D]\./)).toBeVisible();
  await expect(practice.getByText(/\d\s*correct · 2\/5 answered/)).toBeVisible();
  if (SHOTS) await practice.screenshot({ path: `${SHOTS}/04-quick-check.png` });
  // One-at-a-time mode keeps those answers and navigates.
  await practice.getByRole("button", { name: "One at a time" }).click();
  await practice.getByRole("button", { name: "Next" }).click();
  await expect(practice.getByText(/Question 2\s*of 5/).first()).toBeVisible();
  // The topic points on to the previous papers.
  await expect(page.locator("#in-papers").getByRole("link", { name: "Attempt a paper" })).toHaveAttribute("href", "/pyq");

  // Mark complete → tick on syllabus.
  await page.getByRole("button", { name: "Mark as complete" }).click();
  await expect(page.getByRole("button", { name: "Completed" })).toBeVisible();
  await page.goto(EXAM);
  await expect(page.getByText(/1 of \d+ topics done/).first()).toBeVisible();

  // Previous papers.
  await page.goto("/pyq");
  await expect(page.getByRole("link", { name: "Attempt" }).first()).toBeVisible();
  await expectNoHorizontalScroll(page);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/05-papers.png`, fullPage: true });

  // Attempt the free 2024 sample paper.
  await page.getByRole("link", { name: "Attempt" }).first().click();
  await page.getByLabel("I have read the instructions").check();
  await page.getByRole("button", { name: "Start test" }).click();
  await page.waitForURL(/\/attempt$/);
  await expect(page.getByText(/Question 1\s*of \d+/).first()).toBeVisible();

  await page.getByRole("button", { name: /Option A:/ }).click();
  await page.getByRole("button", { name: /Save & Next/ }).click();
  await expect(page.getByText(/Question 2\s*of \d+/).first()).toBeVisible();
  await page.getByRole("button", { name: /Option B:/ }).click();
  await expect(page.getByTestId("save-status")).toHaveAttribute("data-status", "saved", { timeout: 10_000 });
  const timerBefore = await page.getByRole("timer").textContent();
  await expectNoHorizontalScroll(page);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/06-test-runner.png` });

  // Refresh: answers and timer survive (timer keeps counting down, not reset).
  await page.waitForTimeout(1500);
  await page.reload();
  await expect(page.getByText(/Question \d+ of \d+/).first()).toBeVisible();
  const timerAfter = await page.getByRole("timer").textContent();
  expect(timerAfter! <= timerBefore!).toBeTruthy();

  // Submit with confirmation.
  await page.getByRole("button", { name: "Submit", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("Submit test?")).toBeVisible();
  await dialog.getByRole("button", { name: "Submit test" }).click();

  await page.waitForURL(/\/results\//);
  await expect(page.getByText("Your score")).toBeVisible();
  await expect(page.getByText("Answer review")).toBeVisible();
  await expectNoHorizontalScroll(page);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/09-results.png`, fullPage: false });

  // Account shows the attempt.
  await page.goto("/account");
  await expect(page.getByText(/Sample objective paper 2024/).first()).toBeVisible();
});
