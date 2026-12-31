import { execFileSync } from "node:child_process";
import { expect, test } from "@playwright/test";
import postgres from "postgres";
import { databaseUrl, expectNoHorizontalScroll, signIn, uniqueEmail } from "./helpers";

/** What an admin can change without a developer: the home page wording and how a pack looks. */
const sql = postgres(databaseUrl(), { max: 1, prepare: false });
const TITLE = `E2E look ${Date.now()}`;
let copy: unknown;
let bundleId = "";
test.beforeAll(async () => {
  copy = (await sql`select home_copy from public.site_settings where id = 1`)[0]?.home_copy ?? {};
  [{ id: bundleId }] = await sql<{ id: string }[]>`
    insert into public.bundles (exam_id, title, price_inr, is_active)
    select id, ${TITLE}, 49, true from public.exams order by created_at limit 1 returning id`;
});
test.afterAll(async () => {
  await sql`update public.site_settings set home_copy = ${sql.json(copy as never)} where id = 1`;
  await sql`delete from public.bundles where id = ${bundleId}`;
  await sql.end();
});

test("an admin changes the headline and a pack's look", async ({ page, browser }) => {
  const email = uniqueEmail("customise-admin");
  await signIn(page, email, "/");
  expect((await page.goto("/admin/home"))?.status(), "students can't open it").toBe(404);
  execFileSync("pnpm", ["-s", "db:make-admin", email], { stdio: "pipe", shell: true });
  const context = await browser.newContext({ ...test.info().project.use });
  const visitor = await context.newPage();

  await page.goto("/admin/home");
  await expectNoHorizontalScroll(page);
  const first = page.getByLabel("Headline, first line");
  const saved = page.locator("[data-sonner-toast]").filter({ hasText: "Home page saved." });
  const was = await first.inputValue();
  await first.fill("Study with a plan.");
  await page.getByRole("button", { name: "Save home page" }).click();
  await expect(saved).toBeVisible();
  await visitor.goto("/");
  await expect(visitor.getByRole("heading", { level: 1 })).toContainText("Study with a plan.");
  await page.reload();
  await expect(first).toHaveValue("Study with a plan.");
  await first.fill(was);
  await page.getByRole("button", { name: "Save home page" }).click();
  await expect(saved).toBeVisible();
  await visitor.reload();
  await expect(visitor.getByRole("heading", { level: 1 })).toContainText(was || "Prepare calmly.");

  // The pack keeps its original look until it is changed, and the price is never touched.
  await visitor.goto(`/bundles/${bundleId}`);
  await expect(visitor.getByText("Full access pack")).toBeVisible();
  await page.goto("/admin/bundles");
  await page.getByRole("listitem").filter({ hasText: TITLE }).getByRole("button", { name: "Edit" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Label", { exact: true }).fill("Best value");
  await dialog.getByLabel("Offer text").fill("Onam offer");
  await dialog.getByLabel("Headline").fill("Ready by exam day");
  await dialog.getByLabel("Icon").click();
  await page.getByRole("option", { name: "Trophy" }).click();
  await dialog.getByLabel("Animation").click();
  await page.getByRole("option", { name: "Moving shine" }).click();
  await dialog.getByText("Violet", { exact: true }).click();
  await expect(dialog.getByRole("group", { name: "Preview" })).toContainText("Best value");
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(page.locator("[data-sonner-toast]").filter({ hasText: "Bundle saved." })).toBeVisible();
  const [row] = await sql`select look, price_inr from public.bundles where id = ${bundleId}`;
  expect(row).toEqual({
    look: { label: "Best value", offer: "Onam offer", headline: "Ready by exam day", icon: "trophy", color: "violet", animation: "shine" },
    price_inr: 49,
  });
  await visitor.reload();
  for (const text of ["Best value", "Onam offer", "Ready by exam day", "₹49"]) await expect(visitor.getByText(text).first()).toBeVisible();
  await expectNoHorizontalScroll(visitor);
  await context.close();
});
