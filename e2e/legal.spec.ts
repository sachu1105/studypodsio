import { expect, test } from "@playwright/test";
import postgres from "postgres";
import { databaseUrl, expectNoHorizontalScroll } from "./helpers";

/** The policy pages, the links to them, and the "prepared with the help of AI" line where content is shown. */
const POLICIES = [
  ["/terms", "Terms of use"],
  ["/privacy", "Privacy policy"],
  ["/disclaimer", "AI and content disclaimer"],
] as const;

const sql = postgres(databaseUrl(), { max: 1, prepare: false });
test.afterAll(() => sql.end());

test("policy pages open from the footer and are in the sitemap", async ({ page, request }) => {
  const sitemap = await (await request.get("/sitemap.xml")).text();
  for (const [href, title] of POLICIES) {
    await page.goto("/pyq");
    await page.getByRole("contentinfo").getByRole("link", { name: title }).click();
    await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
    await expectNoHorizontalScroll(page);
    expect(sitemap).toContain(`${href}</loc>`);
  }
});

test("nothing about payments while the site takes none", async ({ page, request }) => {
  // The e2e server has no Razorpay keys, so real payments are off.
  expect((await page.goto("/refunds"))?.status()).toBe(404);
  expect(await (await request.get("/sitemap.xml")).text()).not.toContain("/refunds");
  for (const path of ["/terms", "/privacy"]) {
    await page.goto(path);
    await expect(page.getByRole("contentinfo").getByRole("link", { name: "Refund policy" })).toHaveCount(0);
    await expect(page.getByRole("main")).not.toContainText(/razorpay|refund|payment|purchase|paid/i);
  }
});

test("sign-in names the terms and the privacy policy", async ({ page }) => {
  await page.goto("/login");
  const main = page.getByRole("main");
  await expect(main.getByRole("link", { name: "terms of use" })).toHaveAttribute("href", "/terms");
  await expect(main.getByRole("link", { name: "privacy policy" })).toHaveAttribute("href", "/privacy");
});

test("content pages say they are prepared with the help of AI", async ({ page }) => {
  const [paper] = await sql<{ id: string }[]>`
    select p.id from public.pyq_papers p
    where p.paper_type = 'objective' and p.is_published
      and exists (select 1 from public.questions q where q.pyq_paper_id = p.id and q.is_published)
    order by p.year desc limit 1`;
  const paths = ["/current-affairs", "/current-affairs/revise", ...(paper ? [`/pyq/${paper.id}`] : [])];
  for (const path of paths) {
    await page.goto(path);
    const note = page.getByRole("main").getByRole("link", { name: "How we use AI" });
    await expect(note, path).toHaveCount(1);
    await expect(note).toHaveAttribute("href", "/disclaimer");
  }
});
