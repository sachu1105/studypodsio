import { execFileSync } from "node:child_process";
import { expect, test } from "@playwright/test";
import postgres from "postgres";
import { databaseUrl, expectNoHorizontalScroll, signIn, uniqueEmail } from "./helpers";

/** An admin adds links to a syllabus topic; students get them in the syllabus and on the topic's page. */
const sql = postgres(databaseUrl(), { max: 1, prepare: false });
const slug = `e2e-links-${Date.now()}`;
let id = "";
let exam = "";
let subject = "";

test.beforeAll(async () => {
  [{ id, exam, subject }] = await sql<{ id: string; exam: string; subject: string }[]>`
    with sub as (
      select sb.id, e.slug as exam from public.subjects sb join public.exams e on e.id = sb.exam_id
      where sb.kind = 'objective' and e.is_active order by sb.sort_order limit 1
    ), t as (
      insert into public.topics (subject_id, title, slug, sort_order, is_published)
      select id, 'E2E linked topic', ${slug}, 999, true from sub returning id, subject_id
    )
    select t.id, sub.exam, t.subject_id as subject from t, sub`;
});
test.afterAll(async () => {
  await sql`delete from public.topics where slug like 'e2e-links-%'`;
  await sql.end();
});

test("add links to a topic", async ({ page, browser }) => {
  const email = uniqueEmail("links-admin");
  await signIn(page, email, "/");
  execFileSync("pnpm", ["-s", "db:make-admin", email], { stdio: "pipe", shell: true });
  await page.goto(`/admin/topics/${id}`);
  const saved = () => sql`select links from public.topics where id = ${id}`.then((r) => r[0].links);
  const row = (n: number) => page.getByRole("group", { name: "Links" }).getByRole("listitem").nth(n);
  const choose = async (n: number, option: string) => {
    await row(n).getByLabel("Page", { exact: true }).click();
    await page.getByRole("option", { name: option, exact: true }).click();
  };

  // Choosing a page fills in the wording.
  await page.getByRole("button", { name: "Add a link" }).click();
  await choose(0, "Constitution of India");
  await expect(row(0).getByLabel("Button text")).toHaveValue("Constitution of India");
  await row(0).getByLabel("Button text").fill("Read the Articles");

  // A bad address is refused, and nothing typed is lost.
  await page.getByRole("button", { name: "Add a link" }).click();
  await choose(1, "Another address…");
  await row(1).getByLabel("Button text").fill("Article 21A");
  await row(1).getByLabel("Address").fill("javascript:alert(1)");
  await page.getByRole("button", { name: "Save topic" }).click();
  await expect(row(1).getByText("Use a page like /constitution")).toBeVisible();
  await expect(row(0).getByLabel("Button text")).toHaveValue("Read the Articles");
  expect(await saved()).toEqual([]);

  // This site's own address is kept as a path.
  await row(1).getByLabel("Address").fill("https://studypods.in/constitution/21A");
  await expectNoHorizontalScroll(page);
  await page.getByRole("button", { name: "Save topic" }).click();
  await expect(page.getByText("Topic saved.")).toBeVisible();
  expect(await saved()).toEqual([
    { label: "Read the Articles", href: "/constitution" },
    { label: "Article 21A", href: "/constitution/21A" },
  ]);

  const context = await browser.newContext();
  const visitor = await context.newPage();
  await visitor.goto(`/exams/${exam}#subject-${subject}`);
  const links = visitor.getByRole("list", { name: "More on E2E linked topic" });
  await expect(links.getByRole("link")).toHaveText(["Read the Articles", "Article 21A"]);
  await expectNoHorizontalScroll(visitor);
  await visitor.goto(`/exams/${exam}/${slug}`);
  await links.getByRole("link", { name: "Article 21A" }).click();
  await expect(visitor).toHaveURL(/\/constitution\/(article-)?21a/i);
  await expect(visitor.getByRole("heading", { level: 1 })).toBeVisible();
  await context.close();

  // Taking them away.
  await page.reload();
  await page.getByRole("button", { name: "Remove link 2" }).click();
  await page.getByRole("button", { name: "Remove link 1" }).click();
  await page.getByRole("button", { name: "Save topic" }).click();
  await expect.poll(saved).toEqual([]);
});
