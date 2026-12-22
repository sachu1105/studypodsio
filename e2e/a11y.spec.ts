import { execFileSync } from "node:child_process";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { expectNoHorizontalScroll, signIn, uniqueEmail } from "./helpers";
import { features } from "../src/lib/site";

/**
 * Automated WCAG 2.1 A/AA checks (axe) on the main pages, in light and dark mode, signed out, as a student and
 * as an admin. Axe catches contrast, names, labels, landmarks and ARIA misuse; it can't judge everything, so
 * keyboard flows are covered by the journeys in the other specs.
 */

const EXAM = "/exams/kerala-hc-assistant";

async function audit(page: Page, path: string) {
  await page.goto(path);
  await page.waitForLoadState("networkidle");
  await expectNoHorizontalScroll(page);
  expect(await scan(page), `axe violations on ${path}`).toEqual([]);
}

async function scan(page: Page, include?: string) {
  let builder = new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]);
  if (include) builder = builder.include(include);
  const { violations } = await builder.analyze();
  return violations.map(
    (v) =>
      `${v.impact} ${v.id}: ${v.help}\n    ${v.nodes
        .slice(0, 3)
        .map((n) => `${n.target.join(" ")} ${n.failureSummary?.split("\n").pop() ?? ""}`)
        .join("\n    ")}`,
  );
}

async function firstTopicPath(page: Page) {
  await page.goto(EXAM);
  const href = await page.locator(`a[href^="${EXAM}/"]`).first().getAttribute("href");
  expect(href).toBeTruthy();
  return href!;
}

for (const theme of ["light", "dark"] as const) {
  test.describe(`${theme} mode`, () => {
    test.beforeEach(async ({ page }) => {
      await page.addInitScript((t) => window.localStorage.setItem("theme", t), theme);
    });

    test("public pages", async ({ page }) => {
      const syllabus = features.studyNotes ? [EXAM, await firstTopicPath(page)] : [];
      for (const path of ["/", ...syllabus, "/pyq", "/pyq/analysis", "/current-affairs", "/login", "/bundles"]) await audit(page, path);

      await page.goto("/bundles");
      await page.getByRole("link", { name: "View bundle" }).first().click();
      await page.waitForURL(/\/bundles\/[0-9a-f-]{36}$/);
      await audit(page, new URL(page.url()).pathname);
    });

    test("student and admin pages", async ({ page }) => {
      test.setTimeout(150_000);
      const email = uniqueEmail(`a11y-${theme}`);
      await signIn(page, email, "/");
      const topic = await firstTopicPath(page);
      for (const path of [topic, "/pyq", "/account"]) await audit(page, path);

      // A previous paper's intro page.
      await page.goto("/pyq");
      await page.getByRole("link", { name: "Attempt" }).first().click();
      await page.waitForURL(/\/tests\/[0-9a-f-]{36}$/);
      const intro = new URL(page.url()).pathname;
      await audit(page, intro);

      // The test runner, its palette/confirm dialog, then the results page.
      await page.goto(intro);
      const agree = page.getByRole("checkbox", { name: "I have read the instructions" });
      await expect(agree).toHaveCount(1);
      await agree.check();
      await page.getByRole("button", { name: "Start test" }).click();
      await page.waitForURL(/\/attempt$/);
      await audit(page, new URL(page.url()).pathname);
      await page.getByRole("button", { name: "Submit", exact: true }).click();
      const dialog = page.getByRole("dialog");
      await expect(dialog.getByText("Submit test?")).toBeVisible();
      await page.waitForTimeout(400); // let the open animation finish so colours are final
      expect(await scan(page, '[role="dialog"]'), "confirm dialog").toEqual([]);
      await dialog.getByRole("button", { name: "Submit test" }).click();
      await page.waitForURL(/\/results\//);
      await audit(page, new URL(page.url()).pathname);

      execFileSync("pnpm", ["-s", "db:make-admin", email], { stdio: "pipe", shell: true });
      for (const path of ["/admin", "/admin/exams", "/admin/questions", "/admin/pyq", "/admin/payments", "/admin/purchases", "/admin/settings"]) {
        await audit(page, path);
      }
    });
  });
}
