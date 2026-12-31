import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import postgres from "postgres";
import { signIn, uniqueEmail } from "./helpers";

/**
 * "Free for now": a bundle's papers open to everyone and come back on sale in one click each way,
 * because a free paper remembers its bundle. Uses its own throwaway bundle and unpublished paper.
 */

function databaseUrl() {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  const env = readFileSync(".env.local", "utf8");
  return /^DATABASE_URL=(.+)$/m.exec(env)?.[1]?.trim() ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
}

const sql = postgres(databaseUrl(), { max: 1, prepare: false });
const TITLE = `E2E free-for-now ${Date.now()}`;
let bundleId = "";
let paperId = "";

test.beforeAll(async () => {
  const [exam] = await sql<{ id: string }[]>`select id from public.exams order by created_at limit 1`;
  [{ id: bundleId }] = await sql<{ id: string }[]>`
    insert into public.bundles (exam_id, title, price_inr, is_active) values (${exam.id}, ${TITLE}, 49, true) returning id`;
  // Year 1951 can't clash with a real paper; unpublished, so the public site never shows it.
  [{ id: paperId }] = await sql<{ id: string }[]>`
    insert into public.pyq_papers (exam_id, year, paper_type, title, duration_minutes, access, bundle_id, is_published)
    values (${exam.id}, 1951, 'objective', ${TITLE}, 75, 'bundle', ${bundleId}, false) returning id`;
});

test.afterAll(async () => {
  await sql`delete from public.tests where pyq_paper_id = ${paperId}`;
  await sql`delete from public.pyq_papers where id = ${paperId}`;
  await sql`delete from public.bundles where id = ${bundleId}`;
  await sql.end();
});

async function state() {
  const [row] = await sql<{ access: string; bundle_id: string | null; is_active: boolean; is_free: boolean | null; test_bundle: string | null }[]>`
    select p.access, p.bundle_id, b.is_active, t.is_free, t.bundle_id as test_bundle
    from public.pyq_papers p
    join public.bundles b on b.id = ${bundleId}
    left join public.tests t on t.pyq_paper_id = p.id
    where p.id = ${paperId}`;
  return row;
}

test("make a bundle free for now, put it back on sale, and free papers remember their bundle", async ({ page }) => {
  test.setTimeout(120_000);
  const email = uniqueEmail("bundle-admin");
  await signIn(page, email, "/");
  execFileSync("pnpm", ["-s", "db:make-admin", email], { stdio: "pipe", shell: true });

  await page.goto("/admin/bundles");
  const card = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: TITLE }) });
  await expect(card.getByText("On sale", { exact: true })).toBeVisible();

  // Free for now: paper opens to everyone, keeps its bundle; the bundle comes off sale.
  await card.getByRole("button", { name: "Make free for now" }).click();
  await expect(page.getByText("1 paper free for everyone. Bundle is off sale.")).toBeVisible();
  await expect.poll(state).toMatchObject({ access: "free", bundle_id: bundleId, is_active: false, is_free: true, test_bundle: null });
  await expect(card.getByText("Free for now", { exact: true }).first()).toBeVisible();

  // Back on sale: one click restores both.
  await card.getByRole("button", { name: "Put on sale" }).click();
  await expect(page.getByText("1 paper paid again. Bundle is on sale.")).toBeVisible();
  await expect.poll(state).toMatchObject({ access: "bundle", bundle_id: bundleId, is_active: true, is_free: false, test_bundle: bundleId });

  // On the paper, the bundle is the only switch: none is free, and choosing one follows its status.
  await page.goto(`/admin/pyq/${paperId}`);
  const choose = async (option: string | RegExp) => {
    await page.getByLabel("Bundle", { exact: true }).click();
    await page.getByRole("option", { name: option }).click();
    await page.getByRole("button", { name: "Save paper" }).click();
    await expect(page.getByText("Paper saved.").first()).toBeVisible();
  };
  await choose("None (always free)");
  await expect.poll(state).toMatchObject({ access: "free", bundle_id: null, is_free: true });
  // The dropdown keeps showing what was saved, so saving again can't undo it.
  await expect(page.getByLabel("Bundle", { exact: true })).toContainText("None");
  await choose(new RegExp(TITLE));
  await expect.poll(state).toMatchObject({ access: "bundle", bundle_id: bundleId, is_free: false, test_bundle: bundleId });

  // Free for now from the edit window keeps the paper in the bundle.
  await page.goto("/admin/bundles");
  await card.getByRole("button", { name: "Edit" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("checkbox", { name: TITLE })).toBeChecked();
  await dialog.getByRole("radio", { name: "Free for now" }).check();
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Bundle saved.")).toBeVisible();
  await expect.poll(state).toMatchObject({ access: "free", bundle_id: bundleId, is_active: false, is_free: true });

  await page.goto("/admin/pyq");
  await expect(page.getByText(`Free for now · ${TITLE}`)).toBeVisible();
});
