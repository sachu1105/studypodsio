import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import postgres from "postgres";
import { expectNoHorizontalScroll, signIn, uniqueEmail } from "./helpers";
import { features } from "../src/lib/site";

const SHOTS = process.env.SHOTS_DIR;

// This spec edits the shared dev database: remember the site settings and put them back afterwards,
// and remove the questions it imports, so the real site (and its quick checks) isn't left with test data.
function localEnv(key: string) {
  if (process.env[key]) return process.env[key];
  return new RegExp(`^${key}=(.+)$`, "m").exec(readFileSync(".env.local", "utf8"))?.[1]?.trim();
}
function databaseUrl() {
  return localEnv("DATABASE_URL") ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
}
const sql = postgres(databaseUrl(), { max: 1, prepare: false });
type SavedSettings = { announcement: string; announcement_active: boolean; banner: postgres.JSONValue };
let savedSettings: SavedSettings | undefined;
const IMPORTED = /^(Import test|Import AI) \d+:/;

test.beforeAll(async () => {
  [savedSettings] = await sql<SavedSettings[]>`
    select announcement, announcement_active, banner from public.site_settings where id = 1`;
});
test.afterAll(async () => {
  if (savedSettings) {
    await sql`update public.site_settings
              set announcement = ${savedSettings.announcement}, announcement_active = ${savedSettings.announcement_active},
                  banner = ${sql.json(savedSettings.banner)}
              where id = 1`;
  }
  await sql`delete from public.questions where question_text ~ ${IMPORTED.source}`;
  // The PDF it uploads: the file in storage, then its row.
  const files = await sql<{ storage_path: string }[]>`
    delete from public.topic_files where title ~ '^Constitution summary [0-9]+$' returning storage_path`;
  const url = localEnv("NEXT_PUBLIC_SUPABASE_URL");
  const key = localEnv("SUPABASE_SECRET_KEY");
  if (files.length && url && key) {
    const sb = createClient(url, key, { auth: { persistSession: false } });
    await sb.storage.from("topic-files").remove(files.map((f) => f.storage_path));
  }
  await sql.end();
});

function makeAdmin(email: string) {
  execFileSync("pnpm", ["-s", "db:make-admin", email], { stdio: "pipe", shell: true });
}

// A tiny valid PDF.
const PDF = Buffer.from(
  "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n",
);

async function toastText(page: Page, text: string | RegExp) {
  await expect(page.locator("[data-sonner-toast]").filter({ hasText: text }).first()).toBeVisible({ timeout: 10_000 });
}

test("admin panel: access control, settings, import, PDFs, grants", async ({ page, browser }) => {
  test.setTimeout(240_000);
  const stamp = Date.now();
  const adminEmail = uniqueEmail("admin");
  const studentEmail = uniqueEmail("buyer");

  // Student signs in once (so the grant can find them) and sees /admin as 404.
  const studentCtx = await browser.newContext({ ...test.info().project.use });
  const student = await studentCtx.newPage();
  await signIn(student, studentEmail, "/");
  const res = await student.goto("/admin");
  expect(res?.status()).toBe(404);

  // Admin.
  await signIn(page, adminEmail, "/");
  makeAdmin(adminEmail);
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  await expectNoHorizontalScroll(page);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/20-admin-dashboard.png`, fullPage: true });

  // Settings → announcement visible on the site.
  await page.goto("/admin/settings");
  const announcement = `Exam notification expected soon ${stamp}`;
  await page.getByRole("radio", { name: /My own message/ }).check();
  await page.getByRole("textbox", { name: "Message" }).fill(announcement);
  await page.getByRole("button", { name: "Save announcement" }).click();
  await toastText(page, "Announcement saved");
  await student.goto("/");
  await expect(student.getByText(announcement)).toBeVisible();

  // Bulk import: 1 manual ok, 1 AI ok (stays unverified), 1 invalid.
  await page.goto("/admin/questions/import");
  const csv = [
    "topic_slug,question,a,b,c,d,correct,explanation,source,pyq_year",
    `indian-constitution-polity,"Import test ${stamp}: Article 14 deals with?",Equality before law,Freedom of speech,Right to life,Education,a,"**Article 14**.",manual,`,
    `percentages,"Import AI ${stamp}: 50% of 80?",20,40,60,80,b,,ai,`,
    `no-such-topic,"Bad row ${stamp}",x,y,z,w,e,,manual,`,
  ].join("\n");
  await page.getByLabel("…or paste here").fill(csv);
  await page.getByRole("button", { name: /Check & preview/ }).click();
  await expect(page.getByText("2 ready")).toBeVisible();
  await expect(page.getByText("1 with errors")).toBeVisible();
  await expect(page.getByText(/Unknown topic_slug "no-such-topic"/)).toBeVisible();
  await expect(page.getByText(/correct must be a, b, c or d/)).toBeVisible();
  await expectNoHorizontalScroll(page);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/21-import-preview.png`, fullPage: true });
  await page.getByRole("button", { name: /Import 2 questions/ }).click();
  await expect(page.getByText(/Imported 2 questions/).first()).toBeVisible();
  // Importing the same file again: duplicates detected.
  await page.getByLabel("…or paste here").fill(csv);
  await page.getByRole("button", { name: /Check & preview/ }).click();
  await expect(page.getByText("2 duplicates")).toBeVisible();

  await page.goto(`/admin/questions?q=${encodeURIComponent(`Import AI ${stamp}`)}`);
  await expect(page.getByRole("link", { name: new RegExp(`Import AI ${stamp}.*Unverified`) })).toBeVisible();

  // The manual question is verified, so it can appear in the topic's quick check.
  await page.goto(`/admin/questions?q=${encodeURIComponent(`Import test ${stamp}`)}`);
  const imported = page.getByRole("link", { name: new RegExp(`Import test ${stamp}`) });
  await expect(imported).toBeVisible();
  await expect(imported).not.toContainText("Unverified");

  // PDF upload on a topic → student can open it.
  // With one exam, Syllabus opens it directly.
  await page.goto("/admin/exams");
  await page.getByRole("link", { name: /^Indian Constitution & Polity/ }).click();
  await page.getByLabel("PDF file (max 25 MB)").setInputFiles({ name: "constitution.pdf", mimeType: "application/pdf", buffer: PDF });
  await page.getByLabel("Title", { exact: true }).last().fill(`Constitution summary ${stamp}`);
  await page.getByRole("button", { name: "Upload PDF" }).click();
  await toastText(page, "PDF uploaded");
  await expect(page.getByText(`Constitution summary ${stamp}`)).toBeVisible();

  // Students reach topic PDFs from the topic page, which only exists while the syllabus is switched on.
  if (features.syllabus) {
    await student.goto("/exams/kerala-hc-assistant/indian-constitution-polity");
    const dl = student.getByRole("link", { name: "Download" }).last();
    await expect(dl).toBeVisible();
    const href = await dl.getAttribute("href");
    const fileRes = await student.request.get(href!);
    expect(fileRes.status()).toBe(200);
    expect((await fileRes.body()).subarray(0, 5).toString()).toBe("%PDF-");
  }

  // Grant the paid bundle → the student's paid papers unlock.
  await page.goto("/admin/purchases");
  await expectNoHorizontalScroll(page);
  await page.getByRole("button", { name: "Grant access" }).click();
  const grantDialog = page.getByRole("dialog", { name: "Grant access" });
  await grantDialog.getByLabel("Student email").fill(studentEmail);
  await grantDialog.getByRole("button", { name: "Grant access" }).click();
  await toastText(page, /Access granted/);
  await expect(grantDialog).toBeHidden();
  await student.goto("/pyq");
  await expect(student.getByText("Unlocked", { exact: true }).first()).toBeVisible();
  await student.goto("/account");
  await expect(student.getByText("Granted", { exact: true })).toBeVisible();

  await studentCtx.close();
});
