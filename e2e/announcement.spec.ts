import { expect, test } from "@playwright/test";
import postgres from "postgres";
import { databaseUrl, expectNoHorizontalScroll, signIn, uniqueEmail } from "./helpers";
import { execFileSync } from "node:child_process";

/** Admin → Settings: the line above the header (a countdown or the admin's own words, with a link), and the key dates. */
const sql = postgres(databaseUrl(), { max: 1, prepare: false });
const SHOTS = process.env.SHOTS_DIR;
type Saved = { announcement: string; announcement_active: boolean; key_dates_md: string; banner: postgres.JSONValue };
let saved: Saved | undefined;
test.beforeAll(async () => {
  [saved] = await sql<Saved[]>`select announcement, announcement_active, key_dates_md, banner from public.site_settings where id = 1`;
  // As left by an earlier version: nothing chosen yet, and a message about the last date.
  await sql`update public.site_settings set banner = '{}', announcement_active = true, announcement = ${`Final days! Applications close on ${dayFromNow(3).full}`},
            key_dates_md = ${`- **Last date to apply:** ${dayFromNow(3).full} (extended)\n- **Exam date:** Awaited\n---\n- **Pay scale:** ₹39,300 – ₹83,000`} where id = 1`;
});
test.afterAll(async () => {
  if (saved) await sql`update public.site_settings set ${sql({ ...saved, banner: sql.json(saved.banner) as never })} where id = 1`;
  await sql.end();
});

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** A day in India, `add` days from now. */
function dayFromNow(add: number) {
  const d = new Date(Date.now() + 5.5 * 3_600_000 + add * 86_400_000);
  const day = `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
  return { day, full: `${day} ${d.getUTCFullYear()}` };
}

const iso = (add: number) => new Date(Date.now() + 5.5 * 3_600_000 + add * 86_400_000).toISOString().slice(0, 10);

test("the countdown, the admin's own message with a link and a last day, and the key dates", async ({ page, browser }) => {
  test.setTimeout(180_000);
  const email = uniqueEmail("banner-admin");
  await signIn(page, email, "/");
  execFileSync("pnpm", ["-s", "db:make-admin", email], { stdio: "pipe", shell: true });
  const context = await browser.newContext({ ...test.info().project.use });
  const visitor = await context.newPage();
  const bar = visitor.getByRole("region", { name: "Announcement" });
  const preview = page.getByRole("group", { name: "Preview" });

  const toast = async (text: string) => {
    const shown = page.locator("[data-sonner-toast]").filter({ hasText: text });
    await expect(shown).toBeVisible();
    await visitor.goto("/");
  };
  const saveBar = async () => {
    await page.getByRole("button", { name: "Save announcement" }).click();
    await toast("Announcement saved");
    await page.reload();
  };
  const saveLastDate = async (value: string) => {
    await page.getByRole("group", { name: "On the home page" }).getByLabel("Value 1").fill(value);
    await page.getByRole("button", { name: "Save key dates" }).click();
    await toast("Key dates saved");
    await page.reload();
  };

  // A message about the last date, saved before there was a choice, still counts as the countdown.
  await page.goto("/admin/settings");
  await expectNoHorizontalScroll(page);
  await expect(page.getByRole("radio", { name: /Countdown/ })).toBeChecked();
  await expect(preview).toContainText("3 days left to apply");
  await saveBar();
  await expect(bar).toHaveText(`3 days left to apply · . Closes ${dayFromNow(3).day}`);
  await expect(bar.getByRole("link")).toHaveAttribute("href", "/kerala-high-court-assistant");
  for (const width of [320, 390, 1280]) {
    await visitor.setViewportSize({ width, height: 700 });
    await expectNoHorizontalScroll(visitor);
    const box = (await bar.boundingBox())!;
    expect(box.height, `one line at ${width}px`).toBeLessThanOrEqual(42);
    expect(await bar.getByRole("link").evaluate((a) => a.scrollWidth <= a.clientWidth), `fits at ${width}px`).toBe(true);
    if (SHOTS) await visitor.screenshot({ path: `${SHOTS}/banner-${width}.png` });
  }

  // It follows the key dates, and goes away once the day has passed. The rest of the key dates is kept as it was.
  await saveLastDate(dayFromNow(0).full);
  await expect(bar).toContainText("Last day to apply");
  await expect(bar).toContainText("Closes today");
  await saveLastDate(dayFromNow(1).full);
  await expect(bar).toContainText("1 day left to apply");
  await saveLastDate(dayFromNow(-1).full);
  await expect(visitor.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(bar).toHaveCount(0);
  await expect(page.getByText(/has passed, so nothing shows/)).toBeVisible();
  const [{ md }] = await sql`select key_dates_md as md from public.site_settings where id = 1`;
  expect(md).toBe(`- **Last date to apply:** ${dayFromNow(-1).full}\n- **Exam date:** Awaited\n---\n- **Pay scale:** ₹39,300 – ₹83,000`);

  // The admin's own message shows exactly as typed, even when it names the last date.
  await saveLastDate(dayFromNow(3).full);
  const own = `Apply before ${dayFromNow(3).day}!`;
  await page.getByRole("radio", { name: /My own message/ }).check();
  await page.getByRole("textbox", { name: "Message" }).fill(own);
  await expect(preview).toContainText(own);
  await saveBar();
  await expect(bar).toHaveText(own);
  await expect(bar.getByRole("link")).toHaveCount(0);

  // With a link to a page of the site, then to another address.
  await page.getByLabel("Link (optional)").click();
  await page.getByRole("option", { name: "Previous year papers", exact: true }).click();
  await saveBar();
  await expect(bar.getByRole("link")).toHaveAttribute("href", "/pyq");
  await page.getByLabel("Link (optional)").click();
  await page.getByRole("option", { name: "Another address…" }).click();
  const save = page.getByRole("button", { name: "Save announcement" });
  await save.click();
  await expect(page.getByText("Write the address, or choose No link.")).toBeVisible();
  await page.getByLabel("Address").fill("javascript:alert(1)");
  await save.click();
  await expect(page.getByText(/Use a page like/)).toBeVisible();
  await page.getByLabel("Address").fill("https://example.com/notice");
  await saveBar();
  await expect(bar.getByRole("link")).toHaveAttribute("href", "https://example.com/notice");
  await expect(bar.getByRole("link")).toHaveAttribute("target", "_blank");

  // Its last day: still there today, gone the day after.
  await page.getByLabel("Last day to show it (optional)").fill(iso(0));
  await saveBar();
  await expect(bar).toContainText(own);
  await visitor.clock.setFixedTime(new Date(Date.now() + 86_400_000));
  await visitor.goto("/");
  await expect(bar).toHaveCount(0);

  await page.getByRole("radio", { name: /^Off/ }).check();
  await save.click();
  await toast("Announcement turned off");
  await expect(bar).toHaveCount(0);
  await context.close();
});

test("the pages about the site itself are tabs of Settings", async ({ page }) => {
  const email = uniqueEmail("settings-admin");
  await signIn(page, email, "/");
  execFileSync("pnpm", ["-s", "db:make-admin", email], { stdio: "pipe", shell: true });
  await page.setViewportSize({ width: 2560, height: 1200 });
  await page.goto("/admin/settings");
  const tabs = page.getByRole("navigation", { name: "Settings" });
  for (const [tab, heading] of [["Home page", "Home page"], ["Payments", "Payments"], ["Policies", "Policies"], ["Usage", "Usage"], ["Activity log", "Activity log"], ["Announcement & dates", "Announcement and key dates"]]) {
    await tabs.getByRole("link", { name: tab }).click();
    await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
    await expect(tabs.getByRole("link", { name: tab })).toHaveAttribute("aria-current", "page");
    await expect(page.getByRole("navigation", { name: "Admin" }).getByRole("link", { name: "Settings" })).toHaveAttribute("aria-current", "page");
  }
  // On a wide screen the page sits in the middle of the space beside the menu.
  const gaps = await page.evaluate(() => {
    const main = document.querySelector("main")!.getBoundingClientRect();
    const box = document.querySelector("main > div")!.getBoundingClientRect();
    return [box.left - main.left, main.right - box.right];
  });
  expect(Math.abs(gaps[0] - gaps[1])).toBeLessThan(2);
  expect(gaps[0]).toBeGreaterThan(200);
});
