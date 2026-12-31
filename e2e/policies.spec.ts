import { execFileSync } from "node:child_process";
import { expect, test } from "@playwright/test";
import postgres from "postgres";
import { databaseUrl, expectNoHorizontalScroll, signIn, uniqueEmail } from "./helpers";

/** Admin → Policies: edit a policy, see it on the site, and keep payment text hidden while payments are off. */
const sql = postgres(databaseUrl(), { max: 1, prepare: false });
type Row = { slug: string; intro: string; body_md: string; updated_at: Date };
let before: Row[] = [];

test.beforeAll(async () => {
  before = await sql<Row[]>`select * from public.policies where slug = 'terms'`;
  await sql`delete from public.policies where slug = 'terms'`;
});
test.afterAll(async () => {
  await sql`delete from public.policies where slug = 'terms'`;
  if (before[0]) await sql`insert into public.policies ${sql(before[0])}`;
  await sql.end();
});

test("an admin edits a policy and the site shows it", async ({ page, browser }) => {
  const email = uniqueEmail("policy-admin");
  await signIn(page, email, "/");
  expect((await page.goto("/admin/policies"))?.status(), "students can't open it").toBe(404);
  execFileSync("pnpm", ["-s", "db:make-admin", email], { stdio: "pipe", shell: true });

  // A signed-out visitor on another device.
  const visitorCtx = await browser.newContext({ ...test.info().project.use });
  const visitor = await visitorCtx.newPage();
  await visitor.goto("/terms");
  await expect(visitor.getByText("Last updated 30 December 2026")).toBeVisible();

  await page.goto("/admin/policies");
  await expectNoHorizontalScroll(page);
  await page.getByRole("main").getByRole("link", { name: /Terms of use/ }).click();
  const body = page.getByLabel("Text (Markdown)");
  const save = page.getByRole("button", { name: "Save policy" });
  await expect(save).toBeDisabled();
  await expectNoHorizontalScroll(page);
  const original = await body.inputValue();

  // A marker left open would show on the page: refused, and nothing is stored.
  await body.fill(`${original}\n\n[payments]\nNever closed`);
  await save.click();
  await expect(page.getByText(/\[payments\] is never closed/)).toBeVisible();
  expect(await sql`select 1 from public.policies where slug = 'terms'`).toHaveLength(0);

  const stamp = `Edited by a test ${Date.now()}`;
  await body.fill(`${original}\n\n## ${stamp}\n\n[payments]\nOnly with payments on.\n[/payments]\n\nAlways here.`);
  await page.getByRole("button", { name: "preview" }).click();
  const preview = page.getByRole("region", { name: "Preview" });
  await expect(preview.getByRole("heading", { name: stamp })).toBeVisible();
  await expect(preview).not.toContainText("Only with payments on.");
  await save.click();
  await expect(page.locator("[data-sonner-toast]").filter({ hasText: "Terms of use saved." })).toBeVisible();

  const today = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" }).format();
  await visitor.reload();
  await expect(visitor.getByRole("heading", { name: stamp })).toBeVisible();
  await expect(visitor.getByText("Always here.")).toBeVisible();
  await expect(visitor.getByRole("main")).not.toContainText(/Only with payments on|\[\/?payments\]/);
  await expect(visitor.getByText(`Last updated ${today}`)).toBeVisible();

  // Back to the built-in text.
  await page.reload();
  await page.getByRole("button", { name: "Bring back the original text" }).click();
  await save.click();
  await expect(page.locator("[data-sonner-toast]").filter({ hasText: "Terms of use saved." })).toBeVisible();
  await visitor.reload();
  await expect(visitor.getByRole("heading", { name: stamp })).toHaveCount(0);

  await expect
    .poll(async () => (await sql`select 1 from public.audit_logs where actor_email = ${email} and action = 'admin.policy.update'`).length)
    .toBe(2);
  await visitorCtx.close();
});
