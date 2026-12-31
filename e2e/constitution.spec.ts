import { execFileSync } from "node:child_process";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import postgres from "postgres";
import { databaseUrl, expectNoHorizontalScroll, signIn, uniqueEmail } from "./helpers";

/** The Constitution pages: search, Article pages, the number drill, and editing an Article in the admin. */
const sql = postgres(databaseUrl(), { max: 1, prepare: false });
/** An Article nobody is likely to have edited. Its row is put back afterwards all the same. */
const EDITED = "51";
type Row = Record<string, unknown>;
let before: Row[] = [];
test.beforeAll(async () => {
  before = await sql<Row[]>`select * from public.constitution_edits where article_id = ${EDITED}`;
  await sql`delete from public.constitution_edits where article_id = ${EDITED}`;
});
test.afterAll(async () => {
  await sql`delete from public.constitution_edits where article_id = ${EDITED}`;
  if (before[0]) await sql`insert into public.constitution_edits ${sql(before[0])}`;
  await sql.end();
});

const box = (page: Page) => page.getByRole("searchbox", { name: "Article number or topic" });

test("search finds an Article by number, by topic and with a spelling slip", async ({ page }) => {
  await page.goto("/constitution");
  await expectNoHorizontalScroll(page);
  const top = page.getByRole("article");
  for (const [query, title] of [
    ["21A", "Right to education"],
    ["article 21", "Protection of life and personal liberty"],
    ["19(1)(a)", "Protection of certain rights regarding freedom of speech, etc"],
    ["money bill", "Definition of “Money Bills”"],
    ["7th schedule", "Three lists of subjects"],
    ["42nd amendment", "42nd Amendment, 1976"],
  ]) {
    await box(page).fill(query);
    await expect(top.getByRole("heading", { level: 2 }), query).toHaveText(title);
  }
  await box(page).fill("governer");
  await expect(top.getByRole("heading", { level: 2 })).toContainText("Governor");
  await box(page).fill("qqqqzz");
  await expect(page.getByText(/Nothing found for “qqqqzz”/)).toBeVisible();

  // Enter opens the best match, and Back returns to the same search.
  await box(page).fill("21A");
  await expect(top.getByRole("heading", { level: 2 })).toHaveText("Right to education");
  await expect(top).toContainText("86th Amendment");
  await expectNoHorizontalScroll(page);
  await box(page).press("Enter");
  await expect(page).toHaveURL(/\/constitution\/article-21a$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Right to education");
  await page.goBack();
  await expect(box(page)).toHaveValue("21A");
  await expect(top.getByRole("heading", { level: 2 })).toHaveText("Right to education");
});

test("an Article page shows its text, changes, twin and neighbours", async ({ page }) => {
  await page.goto("/constitution/article-72");
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { name: "Full text" })).toBeVisible();
  await expect(main).toContainText("72 + 89 = 161");
  await main.getByRole("link", { name: /Article 161, / }).click();
  await expect(page).toHaveURL(/article-161$/);

  // The text is older than the 107th Amendment here, and the page says so.
  await page.goto("/constitution/article-81");
  await expect(main).toContainText(/Changed after this text was printed: 107th Amendment, 2026/);
  // Removed Articles, one with a slug in the middle of the alphabet, and addresses that don't exist.
  await page.goto("/constitution/article-31");
  await expect(main.getByRole("heading", { name: "No longer in force" })).toBeVisible();
  await expect(page.locator('a[rel="next"]')).toContainText("Article 31A");
  await page.goto("/constitution/21A");
  await expect(page).toHaveURL(/\/constitution\/article-21a$/);
  for (const bad of ["article-396", "article-21zz", "article-0", "nothing"]) {
    expect((await page.goto(`/constitution/${bad}`))?.status(), bad).toBe(404);
  }
});

test("the number drill marks answers and brings missed ones back", async ({ page }) => {
  await page.goto("/constitution");
  await page.getByRole("button", { name: "Start the drill" }).click();
  await expect(page.getByText("1 of 10")).toBeVisible();
  const drill = page.locator("[data-keep-tab-bar]");
  for (let i = 0; i < 10; i++) {
    await expect(page.getByText(`${i + 1} of 10`)).toBeVisible();
    const options = drill.getByRole("button", { name: /^Article \d/ });
    await expect(options).toHaveCount(4);
    await options.first().click();
    await expect(drill.getByText(/^(Correct\.|It's \d+[A-Z]*\.)/)).toBeVisible();
    await expect(drill.getByRole("button", { name: /, correct$/ })).toHaveCount(1);
    await drill.getByRole("button", { name: i === 9 ? "See your score" : "Next" }).click();
  }
  await expect(page.getByText(/^\d+ \/ 10$/)).toBeVisible();
  const score = Number((await page.getByText(/^\d+ \/ 10$/).textContent())!.split(" ")[0]);
  const missed = await page.evaluate(() => JSON.parse(localStorage.getItem("studypods.constitution.missed") ?? "[]"));
  expect(missed).toHaveLength(10 - score);
});

const PAGES = ["/constitution", "/constitution?q=21A", "/constitution/article-19", "/constitution/article-81", "/constitution/preamble", "/constitution/schedules", "/constitution/amendments"];
for (const theme of ["light", "dark"] as const) {
  for (const path of PAGES) {
    test(`accessibility, ${theme}: ${path}`, async ({ page }) => {
      await page.addInitScript((t) => localStorage.setItem("theme", t), theme);
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      if (path.includes("?q")) await page.waitForTimeout(1500); // the results fade in
      await expectNoHorizontalScroll(page);
      const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
      expect(violations.map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => `${n.target} ${n.failureSummary?.split("\n").pop()}`).join(" ; ")}`), `${theme} ${path}`).toEqual([]);
    });
  }
}

test("an admin changes an Article, students see it, and clearing it brings the original back", async ({ page, browser }) => {
  const email = uniqueEmail("constitution-admin");
  await signIn(page, email, "/");
  expect((await page.goto("/admin/constitution"))?.status(), "students can't open it").toBe(404);
  execFileSync("pnpm", ["-s", "db:make-admin", email], { stdio: "pipe", shell: true });
  const context = await browser.newContext({ ...test.info().project.use });
  const visitor = await context.newPage();
  await visitor.goto(`/constitution/article-${EDITED}`);
  const original = await visitor.locator("#gist + p").textContent();

  await page.goto("/admin/constitution");
  await expectNoHorizontalScroll(page);
  await page.getByLabel("Find an Article").fill(`Article ${EDITED}`);
  await page.getByRole("main").getByRole("link", { name: /^51 / }).click();
  const stamp = `Edited by a test ${Date.now()}`;
  const toast = page.locator("[data-sonner-toast]").filter({ hasText: `Article ${EDITED} saved.` });
  await page.getByLabel("In simple words").fill(stamp);
  await page.getByLabel("More search words").fill("zebracrossing");
  await page.getByLabel("Text of the Article").fill("(1) First clause\n  (a) A sub-clause");
  await expectNoHorizontalScroll(page);
  await page.getByRole("button", { name: "Save Article" }).click();
  await expect(toast).toBeVisible();

  await visitor.reload();
  await expect(visitor.locator("#gist + p")).toHaveText(stamp);
  await expect(visitor.getByText("(a) A sub-clause")).toBeVisible();
  await visitor.goto("/constitution?q=zebracrossing");
  await expect(visitor.getByRole("article")).toContainText(stamp);

  await page.reload();
  for (const label of ["In simple words", "More search words", "Text of the Article"]) await page.getByLabel(label).fill("");
  await page.getByRole("button", { name: "Save Article" }).click();
  await expect(toast).toBeVisible();
  expect(await sql`select 1 from public.constitution_edits where article_id = ${EDITED}`).toHaveLength(0);
  await visitor.goto(`/constitution/article-${EDITED}`);
  await expect(visitor.locator("#gist + p")).toHaveText(original!);
  await context.close();
});
