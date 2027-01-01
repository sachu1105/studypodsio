import { expect, test, type Page } from "@playwright/test";
import { expectNoHorizontalScroll, signIn, uniqueEmail } from "./helpers";

/*
 * Previous year papers: a full paper in exam mode (sections, palette, marking, results) and in practice mode
 * (answer revealed per question). Uses the newest paper on the list, whichever that is.
 */

const SHOTS = process.env.SHOTS_DIR;

async function startFromIntro(page: Page, mode?: "Exam mode" | "Practice mode") {
  if (mode) await page.getByLabel(mode).check();
  const start = page.getByRole("button", { name: "Start test" });
  await expect(start).toBeDisabled();
  await page.getByLabel("I have read the instructions").check();
  await start.click();
  await page.waitForURL(/\/attempt$/);
}

test("PYQ paper in exam mode: sections, palette, mark, submit, results", async ({ page }) => {
  await signIn(page, uniqueEmail("pyq"), "/pyq");
  await page.goto("/pyq");
  await page.getByRole("link", { name: "Attempt" }).first().click();
  await expect(page.getByRole("heading", { name: "Sections" })).toBeVisible();
  await expect(page.getByText(/^Previous year paper · \d{4}$/)).toBeVisible();
  await startFromIntro(page);

  // Section tabs and question 1.
  const sections = page.getByRole("navigation", { name: "Sections" });
  await expect(sections.getByRole("button")).not.toHaveCount(1);
  await expect(page.getByText("Question 1", { exact: false }).first()).toBeVisible();
  await expectNoHorizontalScroll(page);

  // Q1: key "1" picks the first option; Save & Next.
  await page.keyboard.press("1");
  await page.getByRole("button", { name: /Save & Next/ }).click();
  // Q2: mark for review with M, answer with the first option, next with N.
  await page.keyboard.press("m");
  await page.keyboard.press("1");
  await page.keyboard.press("n");
  await expect(page.getByText(/Question 3/).first()).toBeVisible();
  await expect(page.getByTestId("save-status")).toHaveAttribute("data-status", "saved", { timeout: 10_000 });

  // Leaving halfway: the list offers the way back in, and answers are still there.
  const runner = page.url();
  await page.goto("/pyq");
  await expect(page.getByText("In progress", { exact: true })).toBeVisible();
  await expectNoHorizontalScroll(page);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/papers-resume.png` });
  await page.getByRole("link", { name: /^Resume/ }).first().click();
  await page.waitForURL(runner);

  // Palette: answered & marked state is announced.
  await page.getByRole("button", { name: "Question palette" }).click();
  await expect(page.getByRole("button", { name: "Question 2: Answered & marked" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Question 1: Answered" })).toBeVisible();
  await page.keyboard.press("Escape");

  // Jump to the second section (it starts after the first one's "answered/total" count) and submit.
  const firstSection = await sections.getByRole("button").first().innerText();
  const firstTotal = Number(/\/(\d+)\s*$/.exec(firstSection)?.[1]);
  await sections.getByRole("button").nth(1).click();
  await expect(page.getByText(new RegExp(`Question ${firstTotal + 1}\\b`)).first()).toBeVisible();
  await page.getByRole("button", { name: "Submit", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("Not visited")).toBeVisible();
  await dialog.getByRole("button", { name: "Submit test" }).click();
  await page.waitForURL(/\/results\//);

  await expect(page.getByRole("heading", { name: "By section" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Topics, weakest first" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Time per question" })).toBeVisible();
  await page.getByRole("link", { name: /^Marked 1$/ }).click();
  await expect(page.getByText("Question 2", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Paper analysis" })).toBeVisible();
  await expectNoHorizontalScroll(page);

  // The list now shows the best score, with a link to this result.
  const result = new URL(page.url()).pathname;
  await page.goto("/pyq");
  await expect(page.getByText(/Best -?[\d.]+ of \d+$/)).toBeVisible();
  await expect(page.getByText(/You have done 1 of \d+/)).toBeVisible();
  await expect(page.getByRole("link", { name: /^Last result/ })).toHaveAttribute("href", result);
  await expect(page.getByRole("link", { name: /^Try again/ })).toBeVisible();
});

test("reading a paper: check an answer by tapping, and jump to any question", async ({ page }) => {
  await page.goto("/pyq");
  await page.getByRole("link", { name: /^Questions of the \d{4} objective paper$/ }).first().click();
  await page.waitForURL(/\/pyq\/\d{4}-objective$/);
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 800 });
    await expectNoHorizontalScroll(page);
  }

  // Tapping an option shows at once if it was right; hiding the answer makes it a fresh question again.
  const q1 = page.locator("#q-1");
  await q1.getByRole("button", { name: /Option A:/ }).click();
  await expect(q1.getByRole("status")).toHaveText(/^(Correct!|Not quite\.) Answer: [a-d]$/i);
  await expect(q1.getByRole("button", { name: /Option B:/ })).toBeDisabled();
  await q1.getByRole("button", { name: "Hide answer" }).click();
  await expect(q1.getByRole("button", { name: /Option B:/ })).toBeEnabled();

  // Phone: the numbers open from the sticky bar, and the question lands just below it.
  const jump = page.getByRole("button", { name: /Go to another question/ });
  await expect(jump).toHaveText(/^Q1\s*\/\d+$/);
  await jump.click();
  await page.getByRole("dialog").getByRole("link", { name: "Question 42", exact: true }).click();
  await expect(page).toHaveURL(/#q-42$/);
  await expect(jump).toHaveText(/^Q42/);
  const bar = (await jump.boundingBox())!;
  await expect.poll(async () => (await page.locator("#q-42").boundingBox())!.y - (bar.y + bar.height)).toBeLessThan(60);
  expect((await page.locator("#q-42").boundingBox())!.y).toBeGreaterThan(bar.y + bar.height);

  // Computer: the same numbers stay beside the paper.
  await page.setViewportSize({ width: 1280, height: 800 });
  const panel = page.getByRole("navigation", { name: "Questions in this paper" });
  await expect(jump).toBeHidden();
  await panel.getByRole("link", { name: "Question 7", exact: true }).click();
  await expect(page.locator("#q-7")).toBeInViewport();
  await expect(panel.getByRole("link", { name: "Question 7", exact: true })).toHaveAttribute("aria-current", "location");
});

test("practice mode shows the answer and explanation after each question", async ({ page }) => {
  await signIn(page, uniqueEmail("practice"), "/pyq");
  await page.goto("/pyq");
  await page.getByRole("link", { name: "Attempt" }).first().click();
  await startFromIntro(page, "Practice mode");
  await expect(page.getByText("Practice", { exact: true })).toBeVisible();
  await expect(page.getByText("Choose an option to check it.")).toBeVisible();

  await page.getByRole("button", { name: /Option B:/ }).click();
  const verdict = page.getByRole("status").filter({ hasText: /Correct!|Not quite/ });
  await expect(verdict).toBeVisible();
  // Locked once checked.
  await expect(page.getByRole("button", { name: /Option A:/ })).toBeDisabled();

  // Survives a reload.
  await page.reload();
  // Resume opens the first unanswered question; go back to Q1.
  await expect(page.getByText("Choose an option to check it.")).toBeVisible();
  await page.getByRole("button", { name: "Previous" }).click();
  await expect(page.getByRole("status").filter({ hasText: /Correct!|Not quite/ })).toBeVisible();
});
