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

const TABS = ["Home", ...(features.syllabus ? ["Syllabus"] : []), "Guides", "Papers", "News"];

test("the right tab is selected on inner pages, and none on account pages", async ({ page }) => {
  const nav = page.getByRole("navigation", { name: "Primary" });
  const current = nav.locator('[aria-current="page"]');
  for (const [path, tab] of [
    ["/constitution/article-21a", "Guides"],
    ["/constitution/schedules", "Guides"],
    ["/guides", "Guides"],
    ["/guides/missiles", "Guides"],
    ["/pyq/analysis", "Papers"],
    ["/bundles", "Papers"],
    ["/current-affairs/revise", "News"],
    ...(features.syllabus ? [["/exams/kerala-hc-assistant/indian-constitution-polity", "Syllabus"]] : []),
  ]) {
    await page.goto(path);
    await expect(current, path).toHaveText(tab);
  }
  await page.goto("/login");
  await expect(nav.getByRole("link")).toHaveText(TABS);
  await expect(current).toHaveCount(0);
  await signIn(page, uniqueEmail("tabs-account"), "/account");
  await expect(page).toHaveURL(/\/account$/);
  await expect(current).toHaveCount(0);
});

for (const signedIn of [false, true]) {
  test(`fits every phone width in both themes, signed ${signedIn ? "in" : "out"}`, async ({ page }) => {
    if (signedIn) await signIn(page, uniqueEmail("tabs-fit"), "/");
    const nav = page.getByRole("navigation", { name: "Primary" });
    const header = page.getByRole("banner");
    for (const theme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: theme });
      for (const width of [320, 360, 375, 412]) {
        const at = `${width}px ${theme}`;
        await page.setViewportSize({ width, height: 740 });
        await page.goto("/constitution/article-21a");
        await page.evaluate((t) => localStorage.setItem("theme", t), theme);
        await page.reload();
        await expect(page.locator("html")).toHaveClass(theme === "dark" ? /dark/ : /light|^(?!.*dark)/);
        await expectNoHorizontalScroll(page);

        const tabs = await nav.getByRole("link").evaluateAll((links) =>
          links.map((a) => {
            const range = document.createRange();
            range.selectNodeContents(a.lastChild!);
            const text = range.getBoundingClientRect();
            const box = a.getBoundingClientRect();
            return { width: box.width, height: box.height, spare: Math.min(text.left - box.left, box.right - text.right), lines: range.getClientRects().length, font: parseFloat(getComputedStyle(a).fontSize) };
          }),
        );
        expect(tabs).toHaveLength(TABS.length);
        for (const [i, tab] of tabs.entries()) {
          expect(Math.abs(tab.width - tabs[0].width), `${at} ${TABS[i]} equal width`).toBeLessThan(0.5);
          expect(Math.min(tab.width, tab.height), `${at} ${TABS[i]} tap area`).toBeGreaterThanOrEqual(48);
          expect(tab.spare, `${at} ${TABS[i]} label inside its tab`).toBeGreaterThan(0.5);
          expect(tab.lines, `${at} ${TABS[i]} one line`).toBe(1);
          expect(tab.font).toBeGreaterThanOrEqual(11);
        }

        const signInLink = header.getByRole("link", { name: "Sign in" });
        const menu = header.getByRole("button", { name: "Account menu" });
        await expect(signedIn ? menu : signInLink).toBeInViewport({ ratio: 1 });
        await expect(signedIn ? signInLink : menu).toHaveCount(0);
        if (SHOTS) {
          await page.waitForTimeout(700);
          await page.screenshot({ path: `${SHOTS}/tabs-${width}-${theme}-${signedIn ? "in" : "out"}.png` });
        }
        if (signedIn && width === 320) {
          await menu.click();
          for (const name of ["My account", "Write to us", "Sign out"]) await expect(page.getByRole("menuitem", { name })).toBeInViewport({ ratio: 1 });
          if (SHOTS) await page.screenshot({ path: `${SHOTS}/menu-${theme}.png` });
          await page.keyboard.press("Escape");
          await expect(page.getByRole("menu")).toHaveCount(0);
        }

        // Nothing at the end of the page is under the bar.
        await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
        await expect(nav).toBeInViewport({ ratio: 1 });
        const footer = (await page.getByRole("contentinfo").boundingBox())!;
        expect(footer.y + footer.height, `${at} footer clear of the bar`).toBeLessThanOrEqual((await nav.boundingBox())!.y + 1);
      }
    }
  });
}

test("a timed test has no tab bar, but its own Exit and Submit", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/pyq");
  const [href] = await page.locator('a[href^="/tests/"]').evaluateAll((links) => links.map((a) => a.getAttribute("href")!));
  test.skip(!href, "No free objective paper is published here");
  await signIn(page, uniqueEmail("tabs-test"), href);
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: /^Start test/ }).click();
  await page.waitForURL(/\/attempt$/);
  await expect(page.getByRole("navigation", { name: "Primary" })).toHaveCount(0);
  await expectNoHorizontalScroll(page);
  await expect(page.getByRole("button", { name: "Submit", exact: true })).toBeInViewport({ ratio: 1 });
  const exit = page.getByRole("button", { name: "Exit", exact: true });
  await expect(exit).toBeInViewport({ ratio: 1 });
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/test-screen.png` });

  // Leaving straight after an answer still saves it.
  const option = page.getByRole("main").getByRole("button", { name: /^Option B/ });
  await option.click();
  await exit.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("the clock keeps running");
  await dialog.getByRole("button", { name: "Keep working" }).click();
  await expect(dialog).toBeHidden();
  await page.context().setOffline(true);
  await page.getByRole("main").getByRole("button", { name: /^Option C/ }).click();
  await exit.click();
  await dialog.getByRole("button", { name: "Leave" }).click();
  await expect(page.getByText(/aren't saved yet/)).toBeVisible();
  await page.context().setOffline(false);
  await dialog.getByRole("button", { name: "Leave" }).click();
  await expect(page).toHaveURL(new RegExp(`${href}$`));
  await page.getByRole("button", { name: /^Resume test/ }).click();
  await page.waitForURL(/\/attempt$/);
  // It resumes at the first unanswered question, so go back to the answered one.
  await page.getByRole("button", { name: "Previous" }).click();
  await expect(page.getByRole("main").getByRole("button", { name: /^Option C/ })).toHaveAttribute("aria-pressed", "true");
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
