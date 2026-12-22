import { expect, test } from "@playwright/test";
import { features } from "../src/lib/site";

/**
 * While topic notes and quick checks are switched off (src/lib/site.ts), students never see them:
 * no nav entry, no links into the syllabus pages, no promises in the copy, and old links land on the papers.
 */
test.skip(features.studyNotes, "Study notes are switched on");

test("study notes switched off: hidden everywhere, old links go to previous papers", async ({ page, request }) => {
  for (const path of ["/", "/pyq", "/pyq/analysis", "/current-affairs"]) {
    await page.goto(path);
    await expect(page.locator('a[href^="/exams"]'), `links into syllabus pages on ${path}`).toHaveCount(0);
  }

  await page.goto("/");
  const body = page.locator("body");
  await expect(body).not.toContainText(/notes|quick check|start studying/i);
  await expect(page.getByRole("link", { name: "Syllabus", exact: true })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Attempt a past paper" })).toBeVisible();

  await page.goto("/exams/kerala-hc-assistant/indian-constitution-polity");
  await expect(page).toHaveURL(/\/pyq$/);

  const sitemap = await (await request.get("/sitemap.xml")).text();
  expect(sitemap).not.toContain("/exams/");
});
