import { expect, test } from "@playwright/test";
import postgres from "postgres";
import { databaseUrl, expectNoHorizontalScroll, signIn, uniqueEmail } from "./helpers";
import { features } from "../src/lib/site";

/*
 * Descriptive: each writing type is a syllabus topic with its guides inline; write an answer (autosave,
 * offline copy, reload), submit, compare with the model answer and self-score; the timed descriptive
 * paper. Uses the seeded précis/letter guides and the newest descriptive paper, whichever that is.
 */

const sql = postgres(databaseUrl(), { max: 1, prepare: false });
test.afterAll(() => sql.end());

const EXAM = "/exams/kerala-hc-assistant";

/** The newest descriptive paper. If it is paid, this student gets its bundle, as a demo purchase would. */
async function grantDescriptiveBundle(email: string) {
  const [paper] = await sql<{ id: string; bundle_id: string | null }[]>`
    select id, bundle_id from public.pyq_papers where paper_type = 'descriptive' and is_published order by year desc limit 1`;
  if (paper.bundle_id) {
    await sql`insert into public.purchases (user_id, bundle_id, method, status, amount)
              select u.id, ${paper.bundle_id}, 'demo', 'paid', 0 from auth.users u where u.email = ${email}`;
  }
  return paper;
}

const ANSWER =
  "Towards Timely Justice. Cases stay pending for years because there are too few judges, too many adjournments and slow records.";

test("writing types are syllabus topics with their guides inline", async ({ page }) => {
  test.skip(!features.syllabus, "The syllabus is switched off");
  // The old descriptive hub now lands on the syllabus.
  await page.goto("/descriptive");
  await expect(page).toHaveURL(new RegExp(`${EXAM}#descriptive$`));
  await page.locator(`a[href="${EXAM}/precis"]`).first().click();
  await expect(page).toHaveURL(`${EXAM}/precis`);
  await expect(page.getByRole("heading", { level: 1, name: "Précis" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "How to write it" })).toBeVisible();
  // The first guide is open, with its table.
  const guide = page.locator("details", { hasText: "How to write a précis" }).first();
  await expect(guide).toHaveAttribute("open", "");
  await expect(guide.getByRole("table")).toBeVisible();
  await expect(page.getByRole("heading", { name: /Important questions/ })).toBeVisible();
  await expectNoHorizontalScroll(page);

  // Old URLs still work.
  await page.goto("/descriptive/precis");
  await expect(page).toHaveURL(`${EXAM}/precis`);
});

test("write, autosave, survive offline, submit and self-score", async ({ page, context }) => {
  test.skip(!features.syllabus, "The syllabus is switched off");
  const email = uniqueEmail("desc");
  await signIn(page, email, `${EXAM}/precis`);
  await grantDescriptiveBundle(email);
  await page.goto(`${EXAM}/precis`);
  await page.getByRole("link", { name: "Write your answer" }).first().click();
  await page.waitForURL(/\/descriptive\/write\//);

  const box = page.getByRole("textbox", { name: "Your answer" });
  const status = page.getByTestId("save-status");
  await expect(page.locator("summary", { hasText: "Passage" })).toBeVisible();
  await box.fill(ANSWER);
  await expect(page.getByText(/^\d+ \/ 70 words$/)).toBeVisible();
  await expect(status).toHaveAttribute("data-status", "saved", { timeout: 10_000 });
  await expectNoHorizontalScroll(page);

  // The draft is on the server: it comes back after a reload.
  await page.reload();
  await expect(page.getByRole("textbox", { name: "Your answer" })).toHaveValue(ANSWER);

  // Offline: kept on the device, saved when the connection returns.
  await context.setOffline(true);
  await page.getByRole("textbox", { name: "Your answer" }).pressSequentially(" Technology helps.");
  await expect(status).toHaveAttribute("data-status", "offline", { timeout: 10_000 });
  const local = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("studypods.desc.draft.")).length);
  expect(local).toBe(1);
  await context.setOffline(false);
  await expect(status).toHaveAttribute("data-status", "saved", { timeout: 15_000 });

  // Submit → model answer side by side → self-score.
  await page.getByRole("button", { name: "Submit", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Submit answer" }).click();
  await page.waitForURL(/\/descriptive\/answers\//);
  await expect(page.getByRole("region", { name: "Model answer" })).toContainText("Towards Timely Justice");
  await expect(page.getByRole("region", { name: "Your answer" })).toContainText("Technology helps.");
  await page.getByLabel(/Keeps all key ideas/).check();
  await page.getByLabel(/Within the word limit/).check();
  await expect(page.getByText("6 / 10", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Save my score" }).click();
  await expect(page.getByRole("button", { name: "Saved" })).toBeVisible();
  await expectNoHorizontalScroll(page);

  // It is in the account's answer history.
  await page.goto("/account");
  const answers = page.getByRole("region", { name: "Written answers" });
  await expect(answers.getByText("6/10")).toBeVisible();
});

test("timed descriptive paper: write, submit, review, score", async ({ page }) => {
  const email = uniqueEmail("descpaper");
  await signIn(page, email, "/pyq");
  const paper = await grantDescriptiveBundle(email);
  await page.goto(`/descriptive/paper/${paper.id}`);
  await expect(page.getByRole("heading", { name: "In this paper" })).toBeVisible();
  const start = page.getByRole("button", { name: "Start paper" });
  await expect(start).toBeDisabled();
  await page.getByLabel("I have read the instructions").check();
  await start.click();
  await page.waitForURL(/\/attempt$/);

  await expect(page.getByRole("timer")).toBeVisible();
  await page.getByRole("textbox", { name: "Answer to question 1" }).fill(ANSWER);
  await page.getByRole("button", { name: /Next/ }).click();
  await page
    .getByRole("textbox", { name: "Answer to question 2" })
    .fill("Sir, the streetlights on Civil Line Road have not worked for three weeks. Please repair them.");
  await expect(page.getByTestId("save-status")).toHaveAttribute("data-status", "saved", { timeout: 10_000 });
  await expectNoHorizontalScroll(page);

  await page.getByRole("button", { name: "Submit", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("Written")).toBeVisible();
  await dialog.getByRole("button", { name: "Submit paper" }).click();
  await page.waitForURL(/\/descriptive\/results\//);

  const questions = await sql<{ marks: string; rubric: { marks: number }[] }[]>`
    select marks, rubric from public.descriptive_questions
    where pyq_paper_id = ${paper.id} and is_published order by pyq_question_no, sort_order`;
  const maxMarks = questions.reduce((sum, q) => sum + Number(q.marks), 0);
  await expect(page.getByText(`2 of ${questions.length} answered`)).toBeVisible();
  const q1 = page.locator("li[id^='q-']").first();
  const [point] = questions[0].rubric;
  if (point) {
    await q1.getByRole("checkbox").first().check();
    await q1.getByRole("button", { name: "Save my score" }).click();
    await expect(page.getByText(new RegExp(`^${Number(point.marks)}\\s*/ ${maxMarks}$`))).toBeVisible();
  } else {
    // Real papers may have no marking points; self-scoring itself is covered by the test above.
    await expect(q1.getByText("No marking points for this question yet.")).toBeVisible();
  }
});
