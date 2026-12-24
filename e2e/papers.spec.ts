import { expect, test, type Page } from "@playwright/test";
import { expectNoHorizontalScroll, signIn, uniqueEmail } from "./helpers";

/*
 * Previous year papers: a full paper in exam mode (sections, palette, marking, results) and in practice mode
 * (answer revealed per question). Uses the newest paper on the list, whichever that is.
 */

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
