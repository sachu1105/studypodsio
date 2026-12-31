import { execFileSync } from "node:child_process";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import postgres from "postgres";
import { databaseUrl, expectNoHorizontalScroll, signIn, uniqueEmail } from "./helpers";

/**
 * Current affairs in a bundle: ticked in Admin → Bundles, locked for everyone who hasn't bought it (with the text
 * left out of the page, not just hidden), open to a buyer, and open to all again when the bundle is free for now.
 * Uses its own stories, year and bundle.
 */
const sql = postgres(databaseUrl(), { max: 1, prepare: false });
const stamp = Date.now();
const TITLE = `E2E paid news ${stamp}`;
const YEAR = 2098;
// A week far from real editions, and a new one each run: the server keeps the pages of an earlier run in its cache.
const plus = (days: number) => new Date(Date.UTC(2001, 0, 1 + days)).toISOString().slice(0, 10);
const week = 7 * (Math.floor(stamp / 1000) % 900);
const [MONDAY, DAY, SUNDAY] = [plus(week), plus(week + 2), plus(week + 6)];
const secret = (n: number | string) => `SECRET${stamp}x${n}`;
const DAILY = `/current-affairs/${DAY}`;
const WEEK = `/current-affairs/week/${MONDAY}`;
const YEAR_PAGE = `/current-affairs/year/${YEAR}`;

const clean = async () => {
  await sql`delete from public.purchases where bundle_id in (select id from public.bundles where title like 'E2E paid news %')`;
  await sql`delete from public.bundles where title like 'E2E paid news %'`;
  await sql`delete from public.ca_items where source_name = 'E2E paid news'`;
  await sql`delete from public.ca_weekly_digests where title = 'E2E week'`;
  await sql`delete from public.ca_year_editions where year = ${YEAR}`;
};

test.beforeAll(async () => {
  await clean();
  for (const n of [1, 2, 3, 4]) {
    await sql`insert into public.ca_items (title, summary_md, category, event_date, source_name, source_url, status, published_at)
      values (${`Paid headline ${n}`}, ${`${secret(n)} text. **Static GK:** The answer is **${secret(`gk${n}`)}**.`}, 'national', ${DAY},
              'E2E paid news', 'https://example.org/story', 'published', ${`${DAY}T0${n}:00:00Z`})`;
  }
  await sql`insert into public.ca_weekly_digests (slug, title, week_start, week_end, is_published)
    values (${MONDAY}, 'E2E week', ${MONDAY}, ${SUNDAY}, true)`;
  const story = (n: number) => ({
    id: `s${n}`, month: n, when: `${n} May`, title: `Year headline ${n}`, text: `${secret(`y${n}`)} text`,
    ask: `Question ${n}?`, answer: secret(`a${n}`), source: { name: "E2E", url: "https://example.org/y" },
  });
  await sql`insert into public.ca_year_editions (year, content, is_published) values (${YEAR}, ${sql.json({
    intro: "Test year.",
    topics: [{ id: "kerala", title: "Kerala", tone: 1, stories: [story(1), story(2), story(3)] }],
    mixUps: [{ title: "Alike", pairs: [["A", secret("mix")]] }],
  })}, true)`;
});
test.afterAll(async () => {
  await clean();
  await sql.end();
});

test("sell current affairs in a bundle", async ({ page, browser }) => {
  test.setTimeout(180_000);
  const email = uniqueEmail("paid-news");
  await signIn(page, email, "/");
  execFileSync("pnpm", ["-s", "db:make-admin", email], { stdio: "pipe", shell: true });
  const context = await browser.newContext();
  const visitor = await context.newPage();
  const html = async (path: string) => (await visitor.goto(path))!.text();
  const toast = (text: string) => page.locator("[data-sonner-toast]").filter({ hasText: text });

  // The year was added behind the site's back: publish it again so the site picks it up.
  await page.goto("/admin/current-affairs/year");
  const edition = page.getByRole("listitem").filter({ hasText: String(YEAR) });
  await edition.getByRole("button", { name: "Unpublish" }).click();
  await edition.getByRole("button", { name: "Publish", exact: true }).click();
  await expect(edition.getByRole("button", { name: "Unpublish" })).toBeVisible();

  // Free to begin with.
  expect(await html(DAILY)).toContain(secret(4));

  // A mistake keeps what was typed and ticked.
  await page.goto("/admin/bundles");
  await page.getByRole("button", { name: "New bundle" }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Name").fill(TITLE);
  await dialog.getByLabel("Price (₹)", { exact: true }).fill("49");
  await dialog.getByLabel("Original price").fill("10");
  await dialog.getByRole("checkbox", { name: "Daily and weekly current affairs" }).check();
  await dialog.getByRole("checkbox", { name: `Current affairs ${YEAR}` }).check();
  await dialog.getByRole("radio", { name: "On sale" }).check();
  await dialog.getByRole("button", { name: "Create bundle" }).click();
  await expect(dialog.getByText("Must be higher than the price")).toBeVisible();
  await expect(dialog.getByLabel("Name")).toHaveValue(TITLE);
  await expect(dialog.getByRole("checkbox", { name: "Daily and weekly current affairs" })).toBeChecked();
  await expect(dialog.getByRole("radio", { name: "On sale" })).toBeChecked();
  const axe = await new AxeBuilder({ page }).include("[role=dialog]").withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(axe.violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.join(" ")} ${n.failureSummary}`))).toEqual([]);
  await dialog.getByLabel("Original price").fill("119");
  await dialog.getByRole("button", { name: "Create bundle" }).click();
  await expect(toast("Bundle created.")).toBeVisible();
  const [{ id }] = await sql<{ id: string }[]>`select id from public.bundles where title = ${TITLE}`;

  // Locked: headlines and the sample stay, nothing else reaches the browser.
  const daily = await html(DAILY);
  for (const n of [1, 2]) expect(daily).toContain(secret(n));
  for (const n of [3, 4]) expect(daily).not.toContain(secret(n));
  await expect(visitor.getByRole("heading", { name: "Paid headline 4" })).toBeVisible();
  // The payment opens as a pop-up, from the card and from a single story.
  const offer = visitor.getByRole("dialog", { name: `Unlock ${TITLE}` });
  const openOffer = async (name: string | RegExp) => {
    await expect(async () => {
      await visitor.getByRole("link", { name }).first().click();
      await expect(offer).toBeVisible({ timeout: 2000 });
    }).toPass();
  };
  await openOffer("Unlock for ₹49");
  await expect(visitor).toHaveURL(DAILY);
  await expect(offer.getByText("₹49", { exact: true })).toBeVisible();
  await offer.getByRole("button", { name: "Close" }).click();
  await expect(offer).toBeHidden();
  await openOffer(/^Unlock this story/);
  await visitor.keyboard.press("Escape");
  await expectNoHorizontalScroll(visitor);
  expect(await html(WEEK)).not.toContain(`SECRET${stamp}`);
  expect(await html(`/current-affairs?q=${secret(3)}`)).not.toContain(`${secret(3)} text`);
  await expect(visitor.getByRole("heading", { name: "Paid headline 3" })).toBeVisible();
  await html("/current-affairs/revise");
  await expect(visitor.getByRole("link", { name: "Unlock for ₹49" })).toBeVisible();
  const year = await html(YEAR_PAGE);
  expect(year).toContain(secret("y1"));
  for (const k of ["y2", "a2", "y3", "a3", "mix"]) expect(year).not.toContain(secret(k));
  await expect(visitor.getByRole("button", { name: "Test yourself" })).toBeHidden();

  // From outside: the year's banner carries the lock, and pressing it offers the payment there.
  await visitor.goto("/current-affairs");
  const banner = visitor.getByRole("region", { name: `${YEAR} in current affairs` });
  await expect(banner.getByRole("link", { name: "See the headlines" })).toHaveAttribute("href", YEAR_PAGE);
  await expect(async () => {
    await banner.click({ position: { x: 20, y: 12 } });
    await expect(offer).toBeVisible({ timeout: 2000 });
  }).toPass();
  await expect(visitor).toHaveURL("/current-affairs");
  await expectNoHorizontalScroll(visitor);
  const offerAxe = await new AxeBuilder({ page: visitor }).include("[role=dialog]").withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(offerAxe.violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.join(" ")} ${n.failureSummary}`))).toEqual([]);

  // Signing in comes back to the same page with the pop-up open.
  const back = `/current-affairs?unlock=${id}`;
  const [{ mode }] = await sql<{ mode: string }[]>`select payment_mode as mode from public.site_settings where id = 1`;
  if (mode === "demo") {
    await expect(offer.getByRole("link", { name: "Sign in to buy" })).toHaveAttribute("href", `/login?next=${encodeURIComponent(back)}`);
    const buyer = await browser.newContext();
    const shop = await buyer.newPage();
    await signIn(shop, uniqueEmail("paid-news-buyer"), "/");
    await shop.goto(back);
    const offered = shop.getByRole("dialog", { name: `Unlock ${TITLE}` });
    await expect(offered).toBeVisible();
    await expect(shop).toHaveURL("/current-affairs");
    await offered.getByRole("button", { name: "Close" }).click();
    // Buying from the banner opens the year.
    await shop.getByRole("region", { name: `${YEAR} in current affairs` }).getByRole("link", { name: "Unlock for ₹49" }).click();
    await offered.getByRole("button", { name: "Buy for ₹49" }).click();
    await shop.getByRole("button", { name: "Pay ₹49 (demo)" }).click();
    await expect(shop).toHaveURL(YEAR_PAGE);
    await expect(shop.getByRole("dialog")).toHaveCount(0);
    await expect(shop.getByText(`${secret("y3")} text`)).toBeVisible();
    await shop.goto("/current-affairs");
    await expect(shop.getByRole("link", { name: "Open the year" })).toBeVisible();
    await buyer.close();
  }

  // The database API doesn't hand it out either.
  await expect(
    sql.begin(async (tx) => {
      await tx`set local role anon`;
      return tx`select summary_md from public.ca_items limit 1`;
    }),
  ).rejects.toThrow(/permission denied/);

  // The bundle page and list say what is inside.
  await visitor.goto("/bundles");
  await expect(visitor.getByRole("listitem").filter({ hasText: TITLE })).toContainText("Daily and weekly current affairs");
  await visitor.goto(`/bundles/${id}`);
  await expect(visitor.getByRole("link", { name: "Daily and weekly current affairs" })).toBeVisible();
  await expectNoHorizontalScroll(visitor);

  // Someone who has it reads everything.
  await sql`insert into public.purchases (user_id, bundle_id, method, status, amount)
    select id, ${id}, 'manual', 'paid', 0 from auth.users where email = ${email}`;
  expect(await (await page.goto(DAILY))!.text()).toContain(secret(4));
  expect(await (await page.goto(WEEK))!.text()).toContain(secret("gk4"));
  expect(await (await page.goto(YEAR_PAGE))!.text()).toContain(secret("a3"));

  // Free for now: open to all again.
  await page.goto("/admin/bundles");
  const card = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: TITLE }) });
  await card.getByRole("button", { name: "Make free for now" }).click();
  await expect(toast("current affairs free for everyone. Bundle is off sale.")).toBeVisible();
  expect(await html(DAILY)).toContain(secret(4));
  expect(await html(YEAR_PAGE)).toContain(secret("a3"));

  // Unticking takes it out of the bundle.
  await card.getByRole("button", { name: "Edit" }).click();
  await dialog.getByRole("checkbox", { name: "Daily and weekly current affairs" }).uncheck();
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(toast("Bundle saved.")).toBeVisible();
  expect(await sql`select kind, ref from public.bundle_items where bundle_id = ${id}`).toMatchObject([{ kind: "ca_year", ref: String(YEAR) }]);
  await context.close();
});
