import { expect, test } from "@playwright/test";
import postgres from "postgres";
import { databaseUrl, expectNoHorizontalScroll, signIn, uniqueEmail } from "./helpers";
import { execFileSync } from "node:child_process";

/** The line above the header: a countdown to the last date to apply, or the admin's own words. Never moving. */
const sql = postgres(databaseUrl(), { max: 1, prepare: false });
const SHOTS = process.env.SHOTS_DIR;
type Saved = { announcement: string; announcement_active: boolean; key_dates_md: string };
let saved: Saved | undefined;
test.beforeAll(async () => {
  [saved] = await sql<Saved[]>`select announcement, announcement_active, key_dates_md from public.site_settings where id = 1`;
});
test.afterAll(async () => {
  if (saved) await sql`update public.site_settings set ${sql(saved)} where id = 1`;
  await sql.end();
});

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** A day in India, `add` days from now. */
function dayFromNow(add: number) {
  const d = new Date(Date.now() + 5.5 * 3_600_000 + add * 86_400_000);
  const day = `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
  return { day, full: `${day} ${d.getUTCFullYear()}` };
}

test("counts down to the last date, goes away after it, and leaves other messages alone", async ({ page, browser }) => {
  const email = uniqueEmail("banner-admin");
  await signIn(page, email, "/");
  execFileSync("pnpm", ["-s", "db:make-admin", email], { stdio: "pipe", shell: true });
  const context = await browser.newContext({ ...test.info().project.use });
  const visitor = await context.newPage();
  const bar = visitor.getByRole("region", { name: "Announcement" });

  const save = async (announcement: string, lastDate: string) => {
    await page.goto("/admin/settings");
    await page.getByLabel("Key dates (Markdown)").fill(`- **Last date to apply:** ${lastDate}\n- **Exam date:** Awaited`);
    await page.getByLabel("Announcement banner").fill(announcement);
    await page.getByLabel("Show the announcement").check();
    await page.getByRole("button", { name: "Save settings" }).click();
    await expect(page.locator("[data-sonner-toast]").filter({ hasText: "Settings saved" })).toBeVisible();
    await visitor.goto("/");
  };

  const in3 = dayFromNow(3);
  await save(`Final days to apply! Kerala High Court Assistant 2026 applications close on ${in3.full}`, `${in3.full} (extended)`);
  await expect(bar).toHaveText(`3 days left to apply · . Closes ${in3.day}`);
  await expect(bar.getByRole("link")).toHaveAttribute("href", "/kerala-high-court-assistant");
  for (const width of [320, 390, 1280]) {
    await visitor.setViewportSize({ width, height: 700 });
    await expectNoHorizontalScroll(visitor);
    const box = (await bar.boundingBox())!;
    expect(box.height, `one line at ${width}px`).toBeLessThanOrEqual(42);
    expect(await bar.getByRole("link").evaluate((a) => a.scrollWidth <= a.clientWidth), `fits at ${width}px`).toBe(true);
    if (SHOTS) await visitor.screenshot({ path: `${SHOTS}/banner-${width}.png` });
  }

  await save("", dayFromNow(0).full);
  await expect(bar).toContainText("Last day to apply");
  await expect(bar).toContainText("Closes today");
  await save("", dayFromNow(1).full);
  await expect(bar).toContainText("1 day left to apply");
  const gone = dayFromNow(-1);
  await save(`Apply by ${gone.full}`, gone.full);
  await expect(visitor.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(bar).toHaveCount(0);
  await save("The 2022 paper is now free", in3.full);
  await expect(bar).toHaveText("The 2022 paper is now free");
  await context.close();
});
