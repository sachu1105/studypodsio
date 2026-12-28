import { expect, test } from "@playwright/test";
import postgres from "postgres";
import { databaseUrl, expectNoHorizontalScroll, signIn, uniqueEmail } from "./helpers";
import { features } from "../src/lib/site";

const SHOTS = process.env.SHOTS_DIR;

test("a visitor answers the free questions on the home page, then is asked to sign in", async ({ page }) => {
  await page.goto("/");
  const card = page.getByRole("group", { name: "Free practice questions" });
  // The whole first question is on the first screen, clear of the tab bar.
  const lastOption = (await card.getByRole("button", { name: /^Option D/ }).boundingBox())!;
  const tabBar = (await page.getByRole("navigation", { name: "Primary" }).boundingBox())!;
  expect(lastOption.y + lastOption.height).toBeLessThanOrEqual(tabBar.y);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/home-first.png` });

  for (let i = 1; i <= 5; i++) {
    await expect(card.getByText(`Question ${i} of 5`, { exact: true }).last()).toBeVisible();
    await card.getByRole("button", { name: /^Option A/ }).click();
    await expect(card.getByRole("status")).toContainText(/Correct!|The answer is/);
    // The result scrolls into view, not hidden behind the Next button.
    const next = card.getByRole("button", { name: i === 5 ? "See your score" : "Next question" });
    await expect
      .poll(async () => {
        const result = (await card.getByRole("status").boundingBox())!;
        return result.y + Math.min(result.height, 80) - (await next.boundingBox())!.y;
      })
      .toBeLessThanOrEqual(0);
    if (SHOTS && i === 1) await page.screenshot({ path: `${SHOTS}/home-answered.png` });
    await next.click();
  }
  const score = card.getByText(/^\d\/5$/);
  await expect(score).toBeVisible();
  // The rows add up to the score.
  const rows = card.getByRole("list", { name: "Your answers by topic" }).getByRole("listitem");
  await expect(rows).toHaveCount(5);
  await expect(rows.filter({ hasText: "Correct:" })).toHaveCount(Number((await score.innerText())[0]));
  await expect(card.getByRole("link", { name: "Sign in free to continue" })).toHaveAttribute("href", /^\/login\?next=/);
  await expectNoHorizontalScroll(page);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/home-score.png` });
});

test("signed out, only the free questions are answered", async ({ page }) => {
  const sql = postgres(databaseUrl());
  const [other] = await sql<{ id: string }[]>`
    select id from questions where is_verified and is_published and source <> 'pyq' limit 1`;
  await sql.end();

  // Send the same request the page sends, but for a question outside the free set.
  await page.route("**/", async (route) => {
    const req = route.request();
    const body = req.postData();
    if (req.method() !== "POST" || !body) return route.fallback();
    await route.continue({ postData: body.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/, other.id) });
  });
  await page.goto("/");
  const card = page.getByRole("group", { name: "Free practice questions" });
  await card.getByRole("button", { name: /^Option A/ }).click();
  await expect(page.getByText("Please sign in to practise.")).toBeVisible();
  await expect(card.getByRole("status")).toHaveCount(0);
});

test("a signed-in student gets their next topic instead", async ({ page }) => {
  test.skip(!features.syllabus, "The syllabus is switched off");
  await signIn(page, uniqueEmail("home"), "/");
  await expect(page.getByText("Your progress")).toBeVisible();
  await expect(page.getByRole("link", { name: /^Start with/ })).toHaveAttribute("href", /^\/exams\//);
  await expect(page.getByRole("group", { name: "Free practice questions" })).toHaveCount(0);
  await expectNoHorizontalScroll(page);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/home-signed-in.png` });

  // Wide screens keep the preview card, with "Continue" beside it.
  await page.setViewportSize({ width: 1366, height: 900 });
  await expect(page.getByRole("link", { name: /^Continue: / })).toHaveAttribute("href", /^\/exams\//);
  await expect(page.getByRole("figure", { name: /^Example/ })).toBeVisible();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/desk-signed-in.png` });
});

test("on a wide screen the preview card gives way to the real questions", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 }, isMobile: false, hasTouch: false });
  const page = await ctx.newPage();
  await page.goto("/");
  const card = page.getByRole("group", { name: "Free practice questions" });
  const preview = page.getByRole("figure", { name: /^Example/ });
  await expect(preview).toBeVisible();
  await expect(card).toBeHidden();
  await page.getByRole("button", { name: "Try 5 free questions" }).click();
  await expect(preview).toHaveCount(0);
  await expect(card).toBeFocused();
  await card.getByRole("button", { name: /^Option A/ }).click();
  await expect(card.getByRole("status")).toContainText(/Correct!|The answer is/);
  await expectNoHorizontalScroll(page);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/desk-trying.png` });
  await ctx.close();
});

test("choosing a topic lights up its questions, and the button opens it", async ({ page }) => {
  await page.goto("/");
  const step = page
    .getByRole("listitem")
    .filter({ has: page.getByRole("heading", { name: /Practise what gets asked/ }) });
  const topics = step.getByRole("listitem").getByRole("button");
  const open = step.getByRole("link", { name: "Practise this topic" });
  const hrefs = new Set<string>();
  for (const i of [1, 0, 2]) {
    const row = topics.nth(i);
    await row.click();
    await expect(row).toHaveAttribute("aria-pressed", "true");
    const n = Number(/(\d+)\s*questions/.exec(await row.innerText())![1]);
    await expect(step.locator('[aria-hidden="true"] > .bg-primary')).toHaveCount(n);
    hrefs.add((await open.getAttribute("href"))!);
  }
  expect(hrefs.size).toBe(3);
  await expect(page).toHaveURL(/\/$/);
  await expectNoHorizontalScroll(page);
  const href = (await open.getAttribute("href"))!;
  await open.click();
  await expect(page).toHaveURL(new RegExp(`${href}$`));
});
