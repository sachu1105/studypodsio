import { execFileSync } from "node:child_process";
import { createServer, type Server } from "node:http";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";
import postgres from "postgres";
import { E2E_CRON_SECRET } from "../playwright.config";
import { expectNoHorizontalScroll, signIn, uniqueEmail } from "./helpers";

/**
 * Current affairs, end to end: a local RSS feed → daily cron (with the e2e server's fake AI) → admin review →
 * public feed, search, bookmarks → weekly digest → quick revise. Cleans up its own rows afterwards.
 */

const FEED_PORT = 4600;
const SHOTS = process.env.SHOTS_DIR;
const auth = { Authorization: `Bearer ${E2E_CRON_SECRET}` };

process.loadEnvFile?.(".env.local");
const sql = postgres(process.env.DATABASE_URL_DIRECT || process.env.DATABASE_URL!, { max: 1, prepare: false });

const todayIST = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
function mondayOf(iso: string) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

function makeAdmin(email: string) {
  execFileSync("pnpm", ["-s", "db:make-admin", email], { stdio: "pipe", shell: true });
}

async function toast(page: Page, text: string | RegExp) {
  await expect(page.locator("[data-sonner-toast]").filter({ hasText: text }).first()).toBeVisible({ timeout: 15_000 });
}

async function axe(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  return violations.map((v) => `${v.impact} ${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(", ")}`);
}

test.afterAll(async () => {
  await sql.end();
});

test("current affairs: ingest, review, publish, read, bookmark, weekly digest, revise", async ({ page, browser, request }) => {
  test.setTimeout(300_000);
  const stamp = String(Date.now());
  const today = todayIST();
  const week = mondayOf(today);
  const pub = new Date(`${today}T03:30:00Z`).toUTCString(); // 09:00 IST today

  const T = {
    a: `Kerala opens coastal highway stretch ${stamp}`,
    b: `ISRO launches weather satellite ${stamp}`,
    c: `RBI keeps repo rate unchanged ${stamp}`,
    d: `Ministry hosts national workshop ${stamp}`,
    tender: `Tender for office furniture ${stamp}`,
    manual: `Kerala announces e-library scheme ${stamp}`,
  };
  const entry = (title: string, slug: string) =>
    `<item><title>${title}</title><link>http://127.0.0.1:${FEED_PORT}/${slug}-${stamp}</link><guid>e2e-${slug}-${stamp}</guid><pubDate>${pub}</pubDate><description>Feed text for ${slug}.</description></item>`;
  const feed = `<?xml version="1.0"?><rss version="2.0"><channel><title>E2E feed</title>${[
    entry(T.a, "a"),
    entry(T.b, "b"),
    entry(T.c, "c"),
    entry(T.d, "d"),
    entry(T.tender, "t"),
  ].join("")}</channel></rss>`;
  const server: Server = createServer((_req, res) => {
    res.writeHead(200, { "content-type": "application/rss+xml" });
    res.end(feed);
  });
  await new Promise<void>((r) => server.listen(FEED_PORT, "127.0.0.1", r));

  // Keep the run hermetic: pause other feeds (e.g. PIB) and restore them afterwards.
  const paused = await sql<{ id: string }[]>`
    update ca_sources set is_active = false where is_active and type = 'rss' returning id`;
  const sourceName = `E2E feed ${stamp}`;

  try {
    // ── Cron auth ────────────────────────────────────────────────
    expect((await request.get("/api/cron/current-affairs")).status()).toBe(401);
    expect((await request.get("/api/cron/current-affairs", { headers: { Authorization: "Bearer nope" } })).status()).toBe(401);

    // ── Admin adds the feed ──────────────────────────────────────
    const adminEmail = uniqueEmail("ca-admin");
    await signIn(page, adminEmail, "/");
    makeAdmin(adminEmail);
    await page.goto("/admin/current-affairs/sources");
    const addForm = page.locator("section").filter({ has: page.getByRole("heading", { name: "Add a source" }) });
    await addForm.getByLabel("Name", { exact: true }).fill(sourceName);
    await addForm.getByLabel("Feed link", { exact: true }).fill(`http://127.0.0.1:${FEED_PORT}/feed.xml`);
    await addForm.getByLabel("Attribution", { exact: true }).fill("Summarised from an e2e test feed.");
    await addForm.getByRole("button", { name: "Add source" }).click();
    await toast(page, "Source added.");
    await expect(page.getByText(sourceName, { exact: true })).toBeVisible();

    // ── Daily cron: drafts only, and idempotent ──────────────────
    const run1 = await request.get("/api/cron/current-affairs", { headers: auth });
    expect(run1.status()).toBe(200);
    const s1 = (await run1.json()).stats;
    expect(s1.newItems).toBe(5);
    expect(s1.drafts).toBeGreaterThanOrEqual(4);
    expect(s1.skipped).toBeGreaterThanOrEqual(1);
    const run2 = await request.get("/api/cron/current-affairs", { headers: auth });
    const s2 = (await run2.json()).stats;
    expect(s2.newItems).toBe(0);
    expect(s2.drafts).toBe(0);

    // Nothing is public before review.
    const visitorCtx = await browser.newContext({ ...test.info().project.use, reducedMotion: "reduce" });
    const visitor = await visitorCtx.newPage();
    await visitor.goto("/current-affairs");
    await expect(visitor.getByRole("heading", { name: T.a })).toHaveCount(0);

    // ── Review queue ─────────────────────────────────────────────
    await page.goto(`/admin/current-affairs?status=draft&q=${stamp}`);
    const card = (title: string): Locator => page.getByRole("article", { name: title });
    await expect(card(T.a)).toBeVisible();
    await expect(card(T.tender)).toHaveCount(0); // skipped by the AI
    await expect(card(T.a).getByRole("link", { name: new RegExp(T.a) })).toHaveAttribute("href", `http://127.0.0.1:${FEED_PORT}/a-${stamp}`);
    await expectNoHorizontalScroll(page);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/40-ca-queue.png`, fullPage: true });

    // Inline edit, then approve one item.
    await card(T.a).getByRole("button", { name: "Edit", exact: true }).click();
    await card(T.a).getByLabel("Summary", { exact: true }).fill(`Edited summary ${stamp}: the new stretch links two coastal districts.`);
    await card(T.a).getByRole("button", { name: "Save changes" }).click();
    await toast(page, "Saved.");
    await expect(card(T.a).getByText(`Edited summary ${stamp}`)).toBeVisible();
    await card(T.a).getByRole("button", { name: "Approve" }).click();
    await toast(page, "Approved 1 item.");
    await expect(card(T.a)).toHaveCount(0);

    // Edit an MCQ.
    await card(T.b).getByRole("button", { name: "Edit MCQ 1" }).click();
    await card(T.b).getByLabel("Question", { exact: true }).fill(`Which agency launched the weather satellite? ${stamp}`);
    await card(T.b).getByRole("button", { name: "Save MCQ" }).click();
    await toast(page, "MCQ saved.");
    await expect(card(T.b).getByText(`Which agency launched the weather satellite? ${stamp}`)).toBeVisible();

    // Delete an MCQ, then add one.
    page.once("dialog", (d) => d.accept());
    await card(T.c).getByRole("button", { name: "Delete MCQ 1" }).click();
    await toast(page, "MCQ deleted.");
    await card(T.c).getByRole("button", { name: "Add MCQ" }).click();
    await card(T.c).getByLabel("Question", { exact: true }).fill(`The RBI's repo rate decision is taken by? ${stamp}`);
    await card(T.c).getByLabel("Option A", { exact: true }).fill("Monetary Policy Committee");
    await card(T.c).getByLabel("Option B", { exact: true }).fill("Finance Commission");
    await card(T.c).getByLabel("Option C", { exact: true }).fill("NITI Aayog");
    await card(T.c).getByLabel("Option D", { exact: true }).fill("SEBI");
    await card(T.c).getByRole("combobox", { name: "Correct option" }).click();
    await page.getByRole("option", { name: "A", exact: true }).click();
    await card(T.c).getByRole("button", { name: "Add MCQ" }).click();
    await toast(page, "MCQ added.");

    // Bulk approve two, reject one.
    await card(T.b).getByRole("checkbox", { name: `Select “${T.b}”` }).check();
    await card(T.c).getByRole("checkbox", { name: `Select “${T.c}”` }).check();
    await page.getByRole("region", { name: "Bulk actions" }).getByRole("button", { name: "Approve selected" }).click();
    await toast(page, "Approved 2 items.");
    await card(T.d).getByRole("button", { name: "Reject" }).click();
    await toast(page, "Rejected 1 item.");
    await expect(page.getByRole("article")).toHaveCount(0);
    expect(await axe(page), "axe on the review queue").toEqual([]);

    // ── Manual add, published straight away ──────────────────────
    await page.goto("/admin/current-affairs/new");
    await page.getByLabel("Title", { exact: true }).fill(T.manual);
    await page.getByLabel("Summary", { exact: true }).fill("The State launched a digital library for students in all public libraries. Exam point: run by the Department of Culture.");
    await page.getByLabel("Source name", { exact: true }).fill("PRD Kerala");
    await page.getByLabel("Source link", { exact: true }).fill("https://prd.kerala.gov.in/");
    await page.getByLabel("Publish now", { exact: true }).check();
    await page.getByRole("button", { name: "Add item" }).click();
    await page.waitForURL(/status=published/);
    await expect(page.getByRole("article", { name: T.manual })).toBeVisible();

    // ── Public feed ──────────────────────────────────────────────
    await visitor.goto("/current-affairs");
    for (const t of [T.a, T.b, T.c, T.manual]) await expect(visitor.getByRole("heading", { name: t })).toBeVisible();
    await expect(visitor.getByRole("heading", { name: T.d })).toHaveCount(0);
    const itemA = visitor.getByRole("article", { name: T.a });
    await expect(itemA.getByText(`Edited summary ${stamp}`)).toBeVisible();
    await expect(itemA.getByRole("link", { name: new RegExp(`Source: ${sourceName}`) })).toHaveAttribute(
      "href",
      `http://127.0.0.1:${FEED_PORT}/a-${stamp}`,
    );
    // Signed out, "Save" asks you to sign in.
    await expect(itemA.getByRole("link", { name: /Save/ })).toHaveAttribute("href", /\/login\?next=/);
    await expectNoHorizontalScroll(visitor);
    expect(await axe(visitor), "axe on /current-affairs").toEqual([]);
    if (SHOTS) await visitor.screenshot({ path: `${SHOTS}/41-ca-feed.png`, fullPage: true });

    // Category chip and search.
    await visitor.getByRole("navigation", { name: "Filter by category" }).getByRole("link", { name: "Kerala", exact: true }).click();
    await visitor.waitForURL(/category=kerala/);
    await expect(visitor.getByRole("heading", { name: T.a })).toBeVisible();
    await expect(visitor.getByRole("heading", { name: T.manual })).toBeVisible();
    await expect(visitor.getByRole("heading", { name: T.b })).toHaveCount(0);
    await visitor.goto("/current-affairs");
    await visitor.getByRole("searchbox", { name: "Search current affairs" }).fill(`repo rate unchanged ${stamp}`);
    await visitor.getByRole("button", { name: "Search" }).click();
    await visitor.waitForURL(/q=/);
    await expect(visitor.getByRole("heading", { name: T.c })).toBeVisible();
    await expect(visitor.getByRole("heading", { name: T.a })).toHaveCount(0);

    // Bookmarks need a login.
    await visitor.goto("/current-affairs/bookmarks");
    await visitor.waitForURL(/\/login\?next=/);

    // ── Student bookmarks an item ────────────────────────────────
    const studentCtx = await browser.newContext({ ...test.info().project.use, reducedMotion: "reduce" });
    const student = await studentCtx.newPage();
    await signIn(student, uniqueEmail("ca-student"), "/current-affairs");
    const save = student.getByRole("article", { name: T.a }).getByRole("button", { name: /Save/ });
    await expect(save).toBeEnabled();
    await save.click();
    await toast(student, "Saved to your bookmarks.");
    await expect(student.getByRole("article", { name: T.a }).getByRole("button", { name: /Saved/ })).toHaveAttribute("aria-pressed", "true");
    await student.goto("/current-affairs/bookmarks");
    await expect(student.getByRole("heading", { name: T.a })).toBeVisible();

    // ── Weekly digest ───────────────────────────────────────────
    const weekly = await request.get(`/api/cron/current-affairs-weekly?week=${today}`, { headers: auth });
    expect(weekly.status()).toBe(200);
    const digest = await weekly.json();
    expect(digest.slug).toBe(week);
    expect(digest.itemCount).toBeGreaterThanOrEqual(4);
    // Re-running is safe: same digest.
    const again = await (await request.get(`/api/cron/current-affairs-weekly?week=${today}`, { headers: auth })).json();
    expect(again.digestId).toBe(digest.digestId);

    await page.goto("/admin/current-affairs/digests");
    const row = page.locator("li").filter({ has: page.locator(`input[name="week"][value="${week}"]`) });
    const publish = row.getByRole("button", { name: "Publish", exact: true });
    if (await publish.isVisible()) {
      await publish.click();
      await toast(page, "Digest published.");
    }
    await expect(row.getByRole("button", { name: "Unpublish" })).toBeVisible();

    await student.goto(`/current-affairs/week/${week}`);
    await expect(student.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(student.getByRole("heading", { name: "Kerala", exact: true })).toBeVisible();
    await expect(student.getByRole("heading", { name: "Science & tech", exact: true })).toBeVisible();
    await expect(student.getByRole("button", { name: /print|pdf/i })).toHaveCount(0);
    await expectNoHorizontalScroll(student);
    expect(await axe(student), "axe on the weekly digest").toEqual([]);
    await expect(student.getByRole("link", { name: /quiz/i })).toHaveCount(0);

    // ── Quick revise ─────────────────────────────────────────────
    await visitor.goto("/current-affairs/revise");
    await expect(visitor.getByText(/^Story 1 of \d+$/)).toBeVisible();
    await visitor.getByRole("button", { name: /Next|Finish/ }).click();
    await expect(visitor.getByText(/^Story 2 of \d+$/)).toBeVisible();
    await visitor.keyboard.press("ArrowRight");
    await expect(visitor.getByText(/^Story 3 of \d+$/)).toBeVisible();
    await visitor.keyboard.press("ArrowLeft");
    await expect(visitor.getByText(/^Story 2 of \d+$/)).toBeVisible();
    await expectNoHorizontalScroll(visitor);
    expect(await axe(visitor), "axe on quick revise").toEqual([]);

    // ── Home widget ──────────────────────────────────────────────
    await visitor.goto("/");
    await expect(visitor.getByRole("heading", { name: /Read the day.s news/ })).toBeVisible();
    await expect(visitor.getByRole("link", { name: "Weekly digest" })).toHaveAttribute(
      "href",
      /\/current-affairs\/week\//,
    );

    await visitorCtx.close();
    await studentCtx.close();
  } finally {
    server.close();
    // Remove this run's rows so the local site isn't left with test stories.
    const items = await sql<{ id: string }[]>`select id from ca_items where title like ${"%" + stamp + "%"}`;
    const ids = items.map((i) => i.id);
    const [dg] = await sql<{ test_id: string | null }[]>`select test_id from ca_weekly_digests where week_start = ${week}`;
    if (dg?.test_id) await sql`delete from tests where id = ${dg.test_id}`;
    await sql`delete from ca_weekly_digests where week_start = ${week}`;
    if (ids.length) {
      const copies = await sql<{ question_id: string }[]>`
        select question_id from ca_questions where ca_item_id in ${sql(ids)} and question_id is not null`;
      await sql`delete from ca_items where id in ${sql(ids)}`;
      if (copies.length) {
        await sql`delete from questions q where q.id in ${sql(copies.map((c) => c.question_id))}
          and not exists (select 1 from attempt_answers a where a.question_id = q.id)`;
      }
    }
    await sql`delete from ca_sources where name = ${sourceName}`;
    if (paused.length) await sql`update ca_sources set is_active = true where id in ${sql(paused.map((p) => p.id))}`;
  }
});

test("current affairs: import a day of news from a JSON file", async ({ page }) => {
  test.setTimeout(180_000);
  const stamp = `E2E-JSON-${Date.now()}`;
  const adminEmail = uniqueEmail("ca-json-admin");
  const day = {
    date: todayIST(),
    source: "E2E source",
    news: [
      {
        title: `${stamp} national item`,
        summary: "The Union Cabinet approved a scheme. Key figures are listed here for revision.",
        category: "national",
        source_url: `https://example.org/${stamp}/a`,
        mcqs: [{ question: "Which body approved it?", options: ["Cabinet", "Senate", "Council", "Board"], answer: "A" }],
      },
      {
        title: `${stamp} kerala item`,
        summary: "The Kerala government announced a programme. Its main points are listed here.",
        category: "Kerala",
        source_url: `https://example.org/${stamp}/b`,
      },
    ],
  };
  const upload = () =>
    page.locator('input[type="file"]').setInputFiles({
      name: "news.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(day, null, 2)),
    });

  await signIn(page, adminEmail, "/");
  makeAdmin(adminEmail);
  try {
    await page.goto("/admin/current-affairs/import");
    await expect(page.getByText("Get the JSON ready")).toBeVisible();
    await expect(page.getByRole("link", { name: "Import JSON" })).toHaveAttribute("aria-current", "page");

    await upload();
    await page.getByRole("button", { name: "Check file" }).click();
    await expect(page.getByText("Looks good.")).toBeVisible();
    await page.getByRole("button", { name: "Import 2 news items" }).click();
    await expect(page.getByRole("heading", { name: "Imported 2 news items" })).toBeVisible();

    const rows = await sql<{ category: string; status: string; mcqs: number }[]>`
      select i.category, i.status, (select count(*)::int from ca_questions q where q.ca_item_id = i.id) as mcqs
      from ca_items i where i.title like ${stamp + "%"} order by i.title`;
    expect(rows.map((r) => [r.category, r.status, r.mcqs])).toEqual([
      ["kerala", "published", 0],
      ["national", "published", 1],
    ]);

    // The same file again: both are recognised and skipped.
    await page.getByRole("button", { name: "Import another file" }).click();
    await upload();
    await page.getByRole("button", { name: "Check file" }).click();
    await expect(page.getByText("There is nothing new to import")).toBeVisible();
  } finally {
    await sql`delete from ca_items where title like ${stamp + "%"}`;
  }
});

test("on a desktop the topics stay beside the stories, and choosing one starts at the top", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  const page = await context.newPage();
  await page.goto("/current-affairs");
  const topics = page.getByRole("navigation", { name: "Filter by category" });
  const search = page.getByRole("searchbox", { name: "Search current affairs" });
  const [list, box, digests] = await Promise.all([topics.boundingBox(), search.boundingBox(), page.getByRole("complementary", { name: "About current affairs" }).boundingBox()]);
  expect(list!.x + list!.width).toBeLessThan(box!.x);
  expect(box!.x + box!.width).toBeLessThan(digests!.x);
  await expectNoHorizontalScroll(page);

  await page.evaluate(() => window.scrollTo(0, 1500));
  const scrolled = await page.evaluate(() => window.scrollY);
  expect(scrolled).toBeGreaterThan(300);
  await expect(topics).toBeInViewport();
  await topics.getByRole("link").nth(1).click();
  await expect(page).toHaveURL(/category=/);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await context.close();
});
