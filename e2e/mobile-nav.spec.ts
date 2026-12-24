import { expect, test } from "@playwright/test";
import { expectNoHorizontalScroll, signIn, uniqueEmail } from "./helpers";
import { features } from "../src/lib/site";

const SHOTS = process.env.SHOTS_DIR;

test("tab bar marks the current page and follows taps and the back button", async ({ page }) => {
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Primary" });
  const current = nav.locator('[aria-current="page"]');
  const highlight = nav.locator('[aria-hidden="true"]').first();
  /** Distance between the middle of the sliding highlight and the middle of a tab. */
  const offset = async (name: string) => {
    const a = (await highlight.boundingBox())!;
    const b = (await nav.getByRole("link", { name }).boundingBox())!;
    return Math.abs(a.x + a.width / 2 - (b.x + b.width / 2));
  };

  await expect(current).toHaveText("Home");
  await expect.poll(() => offset("Home")).toBeLessThan(1);

  await nav.getByRole("link", { name: "News" }).click();
  await expect(page).toHaveURL(/\/current-affairs$/);
  await expect(current).toHaveText("News");
  await expect.poll(() => offset("News")).toBeLessThan(1);

  await page.goBack();
  await expect(current).toHaveText("Home");
  await expect.poll(() => offset("Home")).toBeLessThan(1);
  await expectNoHorizontalScroll(page);
});

test("the tab bar stays on the sign-in page, with Account selected", async ({ page }) => {
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Primary" });
  await nav.getByRole("link", { name: "Account" }).click();
  await expect(page).toHaveURL(/\/login/);
  await expect(nav.locator('[aria-current="page"]')).toHaveText("Account");
  await nav.getByRole("link", { name: "Papers" }).click();
  await expect(page).toHaveURL(/\/pyq$/);
});

test("the tab bar doesn't cover the practice buttons", async ({ page }) => {
  test.skip(!features.syllabus, "The syllabus is switched off");
  await signIn(page, uniqueEmail("mobile-nav"), "/exams/kerala-hc-assistant/indian-constitution-polity");
  const practice = page.locator("#practice");
  await expect(practice.getByRole("button", { name: "Next" })).toBeVisible();
  // Question at the top of the screen, so the buttons stick just above the tab bar.
  await practice.getByRole("heading", { name: "Quick check" }).evaluate((el) => el.scrollIntoView({ block: "center" }));
  await page.waitForTimeout(700); // let the highlight settle
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/practice.png` });

  const bar = (await page.getByRole("navigation", { name: "Primary" }).boundingBox())!;
  for (const name of ["Previous", "Next"]) {
    const button = (await practice.getByRole("button", { name }).boundingBox())!;
    expect(button.y + button.height, name).toBeLessThanOrEqual(bar.y);
  }

  // It also stays put while scrolling through the question.
  await page.mouse.wheel(0, 120);
  await page.waitForTimeout(500);
  await expect(page.getByRole("navigation", { name: "Primary" })).toBeInViewport({ ratio: 1 });
});

test("the tab bar hides while reading down and comes back on the way up", async ({ page }) => {
  await page.goto("/current-affairs");
  const nav = page.getByRole("navigation", { name: "Primary" });
  await expect(page.getByRole("banner").getByRole("link", { name: "Sign in" })).toBeVisible(); // page is running
  await expect(nav).toBeInViewport({ ratio: 1 });

  await page.mouse.wheel(0, 600);
  await expect(nav).not.toBeInViewport();
  await page.mouse.wheel(0, -60);
  await expect(nav).toBeInViewport({ ratio: 1 });

  await page.mouse.wheel(0, 300);
  await expect(nav).not.toBeInViewport();
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect(nav).toBeInViewport({ ratio: 1 });
});
