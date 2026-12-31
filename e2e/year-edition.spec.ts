import { execFileSync } from "node:child_process";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import postgres from "postgres";
import { databaseUrl, expectNoHorizontalScroll, signIn, uniqueEmail } from "./helpers";

/**
 * The year-end current affairs edition, from the JSON upload in Admin to the public page: adding to a year,
 * the month dial, the self-test and accessibility. Uses its own far-off year and removes it afterwards.
 */
const YEAR = 2099;
const PATH = `/current-affairs/year/${YEAR}`;
const ADMIN = "/admin/current-affairs/year";
const sql = postgres(databaseUrl(), { max: 1, prepare: false });

const story = (id: string, when: string, over: Record<string, string> = {}) => ({
  id,
  when,
  title: `Title of ${id}`,
  text: `What happened in the story ${id}, in one plain sentence.`,
  question: `What is asked about ${id}?`,
  answer: `Answer-${id}`,
  source: "E2E source",
  source_url: `https://example.org/${id}`,
  ...over,
});
const first = {
  year: YEAR,
  intro: "A made-up year for the end-to-end tests.",
  topics: [
    { title: "Kerala", stories: [story("late-july", "18 July"), story("early-july", "2 July"), story("big-one", "April", { big_number: "100 km", big_number_label: "in the test" })] },
    { title: "Defence", stories: [story("chief", "30 June", { note: "This part is disputed." })] },
  ],
  mix_ups: [{ title: "Two alike", items: [{ name: "A", meaning: "One" }, { name: "B", meaning: "Two" }] }],
};

test.describe.configure({ mode: "serial" });
const clean = () => sql`delete from public.ca_year_editions where year = ${YEAR}`;
test.beforeAll(clean);
test.afterAll(async () => {
  await clean();
  await sql.end();
});

const paste = (page: Page, data: unknown) => page.getByLabel("Or paste the JSON").fill(typeof data === "string" ? data : JSON.stringify(data));
const check = (page: Page) => page.getByRole("button", { name: "Check file" }).click();

async function violations(page: Page) {
  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  return r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`);
}

test("admin uploads a year, then adds to it", async ({ page }) => {
  test.setTimeout(180_000);
  const email = uniqueEmail("year-admin");
  await signIn(page, email, "/");
  execFileSync("pnpm", ["-s", "db:make-admin", email], { stdio: "pipe", shell: true });
  await page.goto(ADMIN);
  await expectNoHorizontalScroll(page);
  expect(await violations(page)).toEqual([]);

  // A mistake is named by topic and story, and nothing is saved.
  await paste(page, { year: YEAR, topics: [{ title: "Kerala", stories: [{ ...story("x", "sometime"), source_url: undefined }] }] });
  await check(page);
  await expect(page.getByText("Topic 1 (Kerala), story 1 (Title of x): source_url is missing")).toBeVisible();
  await expect(page.getByText(/when must name a month/)).toBeVisible();
  await paste(page, "{ not json");
  await check(page);
  await expect(page.getByText(/not valid JSON/)).toBeVisible();

  // The first upload, as a file.
  await page.locator('input[type="file"]').setInputFiles({ name: "year.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(first)) });
  await check(page);
  await expect(page.getByText(`A new edition for ${YEAR}: 4 new, 0 updated, 0 unchanged.`)).toBeVisible();
  expect((await page.request.get(PATH)).status()).toBe(404);
  await page.getByRole("button", { name: `Save the ${YEAR} edition` }).click();
  await expect(page.getByText(`The ${YEAR} edition now has 4 stories.`)).toBeVisible();
  expect(await (await page.request.get(PATH)).text()).toContain("Title of chief");

  // A second, small file adds one story and corrects another. The rest stays.
  await paste(page, {
    year: YEAR,
    topics: [
      { title: "Sports", stories: [story("cup", "5 March")] },
      { title: "Defence", stories: [story("chief", "30 June", { title: "Corrected chief" })] },
    ],
  });
  await check(page);
  await expect(page.getByText(`Changes to ${YEAR}: 1 new, 1 updated, 0 unchanged.`)).toBeVisible();
  await page.getByRole("button", { name: `Save the ${YEAR} edition` }).click();
  await expect(page.getByText(`The ${YEAR} edition now has 5 stories.`)).toBeVisible();
  const html = await (await page.request.get(PATH)).text();
  for (const t of ["Title of cup", "Corrected chief", "Title of late-july", "Two alike"]) expect(html).toContain(t);

  // Unpublish hides it, publish brings it back.
  const row = page.getByRole("listitem").filter({ hasText: String(YEAR) });
  await row.getByRole("button", { name: "Unpublish" }).click();
  await expect(row.getByText("Hidden")).toBeVisible();
  expect((await page.request.get(PATH)).status()).toBe(404);
  await row.getByRole("button", { name: "Publish", exact: true }).click();
  await expect(row.getByText("Published", { exact: true })).toBeVisible();
  expect((await page.request.get(PATH)).status()).toBe(200);

  // "Replace" says what goes before it goes.
  await page.getByLabel(/Replace the whole year/).check();
  await paste(page, first);
  await check(page);
  await expect(page.getByText("0 new, 1 updated, 3 unchanged, 1 removed.")).toBeVisible();
  await page.getByRole("button", { name: "Save and remove 1" }).click();
  await expect(page.getByText(`The ${YEAR} edition now has 4 stories.`)).toBeVisible();
});

test("opens from current affairs, and is in the sitemap", async ({ page, request }) => {
  await page.goto("/current-affairs");
  await expectNoHorizontalScroll(page);
  await page.getByRole("link", { name: new RegExp(`${YEAR} in current affairs`) }).click();
  await expect(page).toHaveURL(PATH);
  await expect(page.getByRole("heading", { level: 1, name: `${YEAR} in current affairs` })).toBeVisible();
  expect(await (await request.get("/sitemap.xml")).text()).toContain(`${PATH}</loc>`);
  expect((await request.get("/current-affairs/year/1999")).status()).toBe(404);
});

test("a month lists its stories in date order, and an empty month points to the daily editions", async ({ page }) => {
  await page.goto(PATH);
  await page.getByRole("button", { name: /^Jul,/ }).click();
  const july = page.getByRole("region", { name: "July" }).getByRole("listitem");
  await expect(july).toHaveText([/early-july/, /late-july/]);
  await july.getByRole("link", { name: /late-july/ }).click();
  await expect(page).toHaveURL(`${PATH}#late-july`);
  await page.getByRole("button", { name: /^Dec,/ }).click();
  await expect(page.getByRole("link", { name: "Read the daily editions" })).toBeVisible();
  await page.getByRole("button", { name: "Whole year" }).click();
  await expect(page.getByRole("region", { name: "The year's biggest stories" })).toContainText("Title of big-one");
});

test("the self-test hides the answers until asked", async ({ page }) => {
  await page.goto(PATH);
  const chief = page.locator("#chief");
  await expect(chief).toContainText("Answer-chief");
  await page.getByRole("button", { name: "Test yourself" }).click();
  await expect(chief).not.toContainText("Answer-chief");
  await chief.getByRole("button", { name: /Show answer/ }).click();
  await expect(chief).toContainText("Answer-chief");
  await expect(chief.getByRole("heading")).toBeFocused();
  await expect(page.getByText("1 of 4 answers opened.")).toBeVisible();
});

for (const theme of ["light", "dark"] as const) {
  test(`accessible in ${theme} mode`, async ({ page }) => {
    await page.addInitScript((t) => window.localStorage.setItem("theme", t), theme);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(PATH);
    await expectNoHorizontalScroll(page);
    expect(await violations(page)).toEqual([]);
    await page.getByRole("button", { name: /^Jul,/ }).click();
    await page.getByRole("button", { name: "Test yourself" }).click();
    await page.waitForTimeout(500);
    expect(await violations(page)).toEqual([]);
  });
}
