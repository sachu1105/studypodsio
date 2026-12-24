import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import postgres from "postgres";
import { expectNoHorizontalScroll, signIn, uniqueEmail } from "./helpers";

const url =
  process.env.DATABASE_URL ??
  /^DATABASE_URL=(.+)$/m.exec(readFileSync(".env.local", "utf8"))?.[1]?.trim() ??
  "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
const sql = postgres(url, { max: 1, prepare: false });
const tag = `e2e-${Date.now()}`;

test.afterAll(async () => {
  await sql`delete from public.feedback where message like ${`${tag}%`}`;
  await sql.end();
});

test("letters: sent signed out and signed in, read by an admin", async ({ page, browser }) => {
  test.setTimeout(150_000);

  // An address of its own, so repeated runs don't reach the daily limit for signed-out letters.
  const n = Date.now();
  await page.setExtraHTTPHeaders({ "x-forwarded-for": `10.${(n >> 16) & 255}.${(n >> 8) & 255}.${n & 255}` });

  // Signed out: an empty letter stays put, a written one flies off and is thanked.
  await page.goto("/feedback");
  await page.getByRole("button", { name: "Send letter" }).click();
  await expect(page.getByText("Write a few words or pick a rating first.")).toBeVisible();
  await page.getByRole("radio", { name: "4 stars: Very good" }).check({ force: true });
  await page.getByLabel("Dear StudyPods,").fill(`${tag} more maths papers please`);
  await page.getByLabel("your name").fill("Anu");
  await expectNoHorizontalScroll(page);
  await page.getByRole("button", { name: "Send letter" }).click();
  await expect(page.getByTestId("envelope")).toBeVisible();
  await expectNoHorizontalScroll(page);
  await expect(page.getByRole("heading", { name: "Thank you, Anu!" })).toBeFocused({ timeout: 12_000 });
  const [row] = await sql`select * from public.feedback where message like ${`${tag} more%`}`;
  expect(row).toMatchObject({ kind: "suggestion", rating: 4, name: "Anu", email: null, user_id: null, read_at: null });

  // A student who prefers reduced motion: no envelope, straight to the thank-you.
  const email = uniqueEmail("letters");
  const ctx = await browser.newContext({ ...test.info().project.use, reducedMotion: "reduce" });
  const student = await ctx.newPage();
  await signIn(student, email, "/account");
  await student.locator("main").getByRole("link", { name: "Write to us" }).click();
  await student.getByRole("radio", { name: "I need help" }).check({ force: true });
  await student.getByLabel("Dear StudyPods,").fill(`${tag} cannot open a paper`);
  await student.getByRole("button", { name: "Send letter" }).click();
  await expect(student.getByRole("heading", { name: /^Thank you/ })).toBeVisible({ timeout: 3000 });
  await expect(student.getByText(`We'll reply to ${email}.`)).toBeVisible();
  expect((await student.goto("/admin/feedback"))?.status()).toBe(404);

  // The same person as an admin: letters on the account page and in the inbox.
  execFileSync("pnpm", ["-s", "db:make-admin", email], { stdio: "pipe", shell: true });
  await student.goto("/account");
  await expect(student.getByText(`${tag} cannot open a paper`)).toBeVisible();
  await student.getByRole("link", { name: "Open all letters" }).click();
  const letter = student.getByRole("listitem").filter({ hasText: `${tag} more maths` });
  await expect(letter.getByRole("img", { name: "4 out of 5 stars" })).toBeVisible();
  await expectNoHorizontalScroll(student);
  await letter.getByRole("button", { name: "Mark read" }).click();
  await expect(letter).toHaveCount(0);
  await student.goto("/admin/feedback?show=read");
  await expect(letter).toBeVisible();
  student.on("dialog", (d) => d.accept());
  await letter.getByRole("button", { name: "Delete" }).click();
  await expect(letter).toHaveCount(0);
  await ctx.close();
});

for (const theme of ["light", "dark"]) {
  test(`letter form is accessible in ${theme} mode`, async ({ page }) => {
    await page.addInitScript((t) => window.localStorage.setItem("theme", t), theme);
    await page.goto("/feedback");
    const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes[0]?.target}`)).toEqual([]);
  });
}
