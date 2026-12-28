import { expect, test } from "@playwright/test";
import { expectNoHorizontalScroll } from "./helpers";

const SHOTS = process.env.SHOTS_DIR;
const GUIDE = "/kerala-high-court-assistant";

test("exam guide: article on the centre line, contents list follows the reading", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false });
  const page = await ctx.newPage();
  await page.goto(GUIDE);
  const box = (await page.locator("article").boundingBox())!;
  const width = await page.evaluate(() => document.documentElement.clientWidth);
  expect(Math.abs(box.x + box.width / 2 - width / 2)).toBeLessThan(2);

  const toc = page.getByRole("navigation", { name: "On this page" });
  const current = toc.locator('[aria-current="location"]');
  await expect(current).toHaveText("At a glance");
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/guide-desk.png` });
  await toc.getByRole("link", { name: "Eligibility" }).click();
  await expect(current).toHaveText("Eligibility");
  await expect(toc).toBeInViewport();
  if (SHOTS) {
    await page.emulateMedia({ colorScheme: "dark" });
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${SHOTS}/guide-desk-2.png` });
  }
  for (const w of [1024, 1280, 2080]) {
    await page.setViewportSize({ width: w, height: 900 });
    await expectNoHorizontalScroll(page);
  }
  await ctx.close();
});

test("exam guide on a phone: section links above the article", async ({ page }) => {
  await page.goto(GUIDE);
  const toc = page.getByRole("navigation", { name: "On this page" });
  await expect(toc).toHaveCount(1);
  await expect(toc.getByRole("link", { name: "FAQ" })).toBeVisible();
  await expectNoHorizontalScroll(page);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/guide-phone.png` });
});
