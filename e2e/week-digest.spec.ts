import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import postgres from "postgres";
import { databaseUrl, expectNoHorizontalScroll } from "./helpers";

/** The weekly digest page: headlines, the day filter and the Static GK self-test. Uses a week long past and removes it. */
const WEEK = "2001-01-01"; // a Monday
const TAG = "e2e-week-digest";
const sql = postgres(databaseUrl(), { max: 1, prepare: false });

const clean = async () => {
  await sql`delete from public.ca_items where ${TAG} = any(exam_tags)`;
  await sql`delete from public.ca_weekly_digests where week_start = ${WEEK}`;
};
test.beforeAll(async () => {
  await clean();
  const add = (title: string, category: string, day: string, summary: string) => sql`
    insert into public.ca_items (title, summary_md, category, event_date, source_name, source_url, status, published_at, exam_tags)
    values (${title}, ${summary}, ${category}, ${day}, 'E2E source', 'https://example.org/week', 'published', ${day + "T06:30:00Z"}, ${[TAG]})`;
  await add("A national story", "national", "2001-01-01", "National text. **Static GK:** The Act was passed in **1949**.");
  await add("A Kerala story", "kerala", "2001-01-03", "Kerala text. **Static GK:** Its headquarters is in **Kottayam**.");
  await add("A story with no fixed fact", "sports", "2001-01-03", "Sports text.");
  // The stored count is wrong on purpose: pages count the stories themselves.
  await sql`insert into public.ca_weekly_digests (week_start, week_end, title, slug, is_published, item_count)
    values (${WEEK}, '2001-01-07', 'E2E week', ${WEEK}, true, 99)`;
});
test.afterAll(async () => {
  await clean();
  await sql.end();
});

test("weekly digest: skim, filter by day, and test yourself on the Static GK", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const axe = async () => (await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id);

  await page.goto(`/current-affairs/week/${WEEK}`);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("1–7 January 2001");
  await expect(page.getByText("3 stories across 3 topics")).toBeVisible();
  await expect(page.getByRole("heading", { level: 2 }).first()).toHaveText("Kerala");

  // Headlines first; a tap opens the story.
  await expect(page.getByText("Kerala text.")).toBeHidden();
  await page.getByRole("button", { name: "A Kerala story" }).click();
  await expect(page.getByText("Kerala text.")).toBeVisible();
  expect(await axe()).toEqual([]);
  await expectNoHorizontalScroll(page);

  // Paper gets every story in full.
  await page.emulateMedia({ media: "print" });
  await expect(page.getByText("National text.")).toBeVisible();
  await page.emulateMedia({ media: "screen" });

  // One day only.
  await expect(page.getByRole("button", { name: "2 Tue, 0 stories" })).toBeDisabled();
  await page.getByRole("button", { name: "3 Wed, 2 stories" }).click();
  await expect(page.getByRole("button", { name: "A national story" })).toHaveCount(0);
  await page.getByRole("button", { name: "Show the whole week" }).click();
  await expect(page.getByRole("button", { name: "A national story" })).toBeVisible();

  // Static GK, covered and uncovered.
  await page.getByRole("button", { name: "Static GK", exact: true }).click();
  await expect(page.getByText("1949")).toBeVisible();
  await page.getByRole("button", { name: "Hide the answers" }).click();
  const blanks = page.getByRole("button", { name: "Show the hidden answer" });
  await expect(blanks).toHaveCount(2);
  await expect(page.getByText("1949")).toBeHidden();
  expect(await axe()).toEqual([]);
  await blanks.last().click();
  await expect(page.getByText("1949")).toBeVisible();
  await expect(blanks).toHaveCount(1);

  // Back to the story behind a line.
  await page.getByRole("button", { name: "A national story" }).click();
  await expect(page.getByText("National text.")).toBeInViewport();
  expect(errors).toEqual([]);
});
