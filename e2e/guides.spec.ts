import { execFileSync } from "node:child_process";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import postgres from "postgres";
import { databaseUrl, expectNoHorizontalScroll, signIn, uniqueEmail } from "./helpers";

/** The Guides menu, and the Space & Missiles guide: search, timeline, missile filters, drill and its admin pages. */
const sql = postgres(databaseUrl(), { max: 1, prepare: false });
const SHOTS = process.env.SHOTS_DIR;
type Row = Record<string, unknown>;
let before: Row[] = [];
test.beforeAll(async () => {
  before = await sql<Row[]>`select * from public.guide_entries`;
  await sql`delete from public.guide_entries`;
});
test.afterAll(async () => {
  await sql`delete from public.guide_entries`;
  if (before.length) await sql`insert into public.guide_entries ${sql(before)}`;
  await sql.end();
});

const box = (page: Page) => page.getByRole("searchbox", { name: "Mission, missile, year or type" });
const results = (page: Page) => page.getByRole("list", { name: "Results" }).getByRole("heading", { level: 2 });

test("the desktop menu opens Guides, and the phone tab opens the page of cards", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/constitution/article-21a");
  const nav = page.getByRole("navigation", { name: "Main" });
  const trigger = nav.getByRole("button", { name: "Guides" });
  await expect(trigger).toContainText("current section");
  await trigger.click();
  await expect(page.getByRole("menuitem")).toHaveCount(3);
  await expect(page.getByRole("menuitem", { name: /^Constitution/ })).toHaveAttribute("aria-current", "page");
  await page.waitForTimeout(300);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/menu-desktop.png` });
  await page.getByRole("menuitem", { name: /^Space & Missiles/ }).click();
  await expect(page).toHaveURL(/\/guides\/space$/);
  await expect(page.getByRole("menu")).toHaveCount(0); // closed again
  await trigger.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menuitem", { name: /^Constitution/ })).toBeFocused();
  await page.keyboard.press("End");
  await expect(page.getByRole("menuitem", { name: "All guides" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/guides$/);

  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto("/");
  await page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: "Guides" }).click();
  await expect(page).toHaveURL(/\/guides$/);
  for (const [name, url] of [["Constitution", /\/constitution$/], ["Space & Missiles", /\/guides\/space$/]] as const) {
    await page.goto("/guides");
    await page.getByRole("main").getByRole("link", { name: new RegExp(`^${name}`) }).click();
    await expect(page).toHaveURL(url);
  }
});

test("search understands a name, a year, a type and a spelling slip, over both tabs", async ({ page }) => {
  await page.goto("/guides/space");
  for (const [query, names] of [
    ["Chandrayaan", ["Chandrayaan-1", "Chandrayaan-2", "Chandrayaan-3"]],
    ["1975", ["Aryabhata"]],
    ["surface to air", ["Akash", "Trishul"]],
    ["chandrayan 3", ["Chandrayaan-3"]],
    ["agni5", ["Agni-5"]],
    ["k4", ["K-4"]],
    ["anti-tank", ["Nag"]],
  ] as const) {
    await box(page).fill(query);
    await expect(results(page), query).toHaveText([...names]);
  }
  await box(page).fill("qqqqzz");
  await expect(page.getByText(/Nothing found for “qqqqzz”/)).toBeVisible();
  await box(page).fill("IGMDP");
  await expect(page.getByText("Asked in 2024").first()).toBeVisible();
  await page.reload();
  await expect(box(page)).toHaveValue("IGMDP");
  await page.getByRole("button", { name: "Clear search" }).click();
  await expect(page.getByRole("heading", { name: "10 facts to know first" })).toBeVisible();
  await expect(page).toHaveURL(/\/guides\/space$/);
});

test("the timeline opens a card, and an address can open one", async ({ page }) => {
  await page.goto("/guides/space");
  const card = page.locator("#aryabhata");
  await expect(card.getByText("Purpose")).toBeHidden();
  await card.locator("summary").click();
  await expect(card.getByText("India's first satellite, built to learn")).toBeVisible();
  await expect(page.locator("#gaganyaan summary")).toContainText("Planned");
  await page.goto("/guides/missiles#nag");
  await expect(page.locator("#nag").getByText("Fired from")).toBeVisible();
});

test("missiles filter by type and range", async ({ page }) => {
  await page.goto("/guides/missiles");
  const names = page.locator("section", { has: page.getByRole("heading", { name: "Compare the missiles" }) }).locator("summary");
  const press = (group: string, name: string) => page.getByRole("group", { name: group }).getByRole("button", { name, exact: true }).click();
  const all = await names.count();
  expect(all).toBeGreaterThan(10);
  await press("Type", "Surface to air");
  await expect(names).toHaveCount(2);
  await press("Range", "Over 1,000 km");
  await expect(page.getByText("No missile here has both.")).toBeVisible();
  await press("Type", "Surface to surface");
  await expect(names.first()).toContainText("2,000 km");
  await expect(names.last()).toContainText("Agni-5");
  await press("Type", "All types");
  await press("Range", "Any range");
  await expect(names).toHaveCount(all);
});

for (const area of ["space", "missiles"] as const) {
  test(`the ${area} drill marks answers, explains them and brings missed ones back`, async ({ page }) => {
    await page.goto(`/guides/${area}`);
    await page.getByRole("button", { name: "Start the drill" }).click();
    const drill = page.locator("[data-keep-tab-bar]");
    const options = drill.locator("button.rounded-2xl");
    for (let i = 0; i < 10; i++) {
      await expect(drill.getByText(`${i + 1} of 10`)).toBeVisible();
      await expect(options).toHaveCount(4);
      await options.first().click();
      await expect(drill.getByText(/^(Correct\.|It's .+\.)$/)).toBeVisible();
      await expect(drill.getByRole("button", { name: /, correct$/ })).toHaveCount(1);
      if (i === 0) {
        const href = (await drill.getByRole("link", { name: "Read it" }).getAttribute("href"))!;
        await drill.getByRole("link", { name: "Read it" }).click();
        await expect(page.locator(href)).toHaveAttribute("open", "");
      }
      await drill.getByRole("button", { name: i === 9 ? "See your score" : "Next" }).click();
    }
    const score = Number((await page.getByText(/^\d+ \/ 10$/).textContent())!.split(" ")[0]);
    const missed = await page.evaluate((a) => JSON.parse(localStorage.getItem(`studypods.${a}.missed`) ?? "[]"), area);
    expect(missed).toHaveLength(10 - score);
  });
}

for (const theme of ["light", "dark"] as const) {
  for (const path of ["/guides", "/guides/space#chandrayaan-3", "/guides/space?q=agni", "/guides/missiles#brahmos"]) {
    for (const width of [320, 1280]) {
      test(`accessibility, ${theme}, ${width}px: ${path}`, async ({ page }) => {
        await page.addInitScript((t) => localStorage.setItem("theme", t), theme);
        await page.setViewportSize({ width, height: 900 });
        await page.goto(path);
        await page.waitForLoadState("networkidle");
        await expectNoHorizontalScroll(page);
        if (SHOTS) await page.screenshot({ fullPage: true, path: `${SHOTS}/${path.replace(/\W+/g, "-")}-${width}-${theme}.png` });
        const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
        expect(violations.map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => `${n.target} ${n.failureSummary?.split("\n").pop()}`).join(" ; ")}`), `${theme} ${path} ${width}`).toEqual([]);
      });
    }
  }
}

test("an admin edits, hides, adds and deletes cards, and changes the facts", async ({ page, browser }) => {
  const email = uniqueEmail("space-admin");
  await signIn(page, email, "/");
  expect((await page.goto("/admin/space"))?.status(), "students can't open it").toBe(404);
  execFileSync("pnpm", ["-s", "db:make-admin", email], { stdio: "pipe", shell: true });
  const context = await browser.newContext({ ...test.info().project.use });
  const visitor = await context.newPage();
  const toast = (text: string) => page.locator("[data-sonner-toast]").filter({ hasText: text }).first();

  // Edit, then put the original back.
  await page.goto("/admin/space");
  await expectNoHorizontalScroll(page);
  await page.getByRole("link", { name: /^Gaganyaan/ }).click();
  await page.getByLabel("Result").fill("G1 flew, says a test.");
  await page.getByLabel("Source link").fill("not a link");
  await page.getByRole("button", { name: "Save card" }).click();
  await expect(page.getByText("Use a full https:// address.")).toBeVisible();
  await page.getByLabel("Source link").fill("https://www.isro.gov.in/Gaganyaan.html");
  await page.getByRole("button", { name: "Save card" }).click();
  await expect(toast("Gaganyaan saved.")).toBeVisible();
  await visitor.goto("/guides/space#gaganyaan");
  await expect(visitor.getByText("G1 flew, says a test.")).toBeVisible();
  await page.reload();
  page.on("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Put back the original" }).click();
  await expect(page).toHaveURL(/\/admin\/space$/);
  await visitor.reload();
  await expect(visitor.locator("#gaganyaan")).toContainText("Not flown yet.");

  // Hide one.
  await page.goto("/admin/space/trishul");
  await page.getByLabel("Hide from students").check();
  await page.getByRole("button", { name: "Save card" }).click();
  await expect(toast("Trishul saved.")).toBeVisible();
  await visitor.goto("/guides/missiles");
  await expect(visitor.locator("#akash")).toHaveCount(1);
  await expect(visitor.locator("#trishul")).toHaveCount(0);

  // Add a missile, find it, delete it.
  await page.goto("/admin/space/new");
  await page.getByLabel("Tab").click();
  await page.getByRole("option", { name: "Missiles" }).click();
  await page.getByLabel("Type").click();
  await page.getByRole("option", { name: "Air to air" }).click();
  for (const [label, value] of [
    ["Name", "Zebra Test"], ["Date line", "In tests"], ["Purpose", "To test."], ["Fired from", "A browser"], ["Status", "Works."], ["One line to remember", "Stripes."],
    ["Range, as shown", "42 km"], ["Longest range in km", "42"], ["Asked in", "2021"], ["Source link", "https://example.com/"],
  ]) await page.getByLabel(label, { exact: true }).fill(value);
  await page.getByLabel("Source", { exact: true }).fill("Test");
  await page.getByRole("button", { name: "Add card" }).click();
  await expect(page).toHaveURL(/\/admin\/space\/zebra-test$/);
  await expectNoHorizontalScroll(page);
  await visitor.goto("/guides/space?q=zebra");
  await expect(results(visitor)).toHaveText(["Zebra Test"]);
  await expect(visitor.getByText("Asked in 2021")).toBeVisible();
  await page.getByRole("button", { name: "Delete card" }).click();
  await expect(page).toHaveURL(/\/admin\/space$/);
  await visitor.reload();
  await expect(visitor.getByText(/Nothing found for “zebra”/)).toBeVisible();

  // The facts list.
  const facts = page.getByLabel("Space: facts to know first");
  const original = await facts.inputValue();
  await facts.fill("1975: A test fact.\nNo heading here");
  await page.getByRole("button", { name: "Save space facts" }).click();
  await expect(toast("Space facts saved.")).toBeVisible();
  await visitor.goto("/guides/space");
  await expect(visitor.getByRole("heading", { name: "2 facts to know first" })).toBeVisible();
  await facts.fill("");
  await page.getByRole("button", { name: "Save space facts" }).click();
  await expect.poll(async () => (await sql`select 1 from public.guide_entries where id = 'facts-space'`).length).toBe(0);
  await page.reload();
  await expect(facts).toHaveValue(original);
  await context.close();
});
