import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import postgres from "postgres";
import { expectNoHorizontalScroll, latestOtp, signIn, uniqueEmail } from "./helpers";

function databaseUrl() {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  return /^DATABASE_URL=(.+)$/m.exec(readFileSync(".env.local", "utf8"))?.[1]?.trim() ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
}
const sql = postgres(databaseUrl(), { max: 1, prepare: false });
test.afterAll(async () => {
  await sql.end();
});

type LogRow = { action: string; ok: boolean; actor_id: string | null; actor_email: string | null; summary: string; ip: string | null; user_agent: string | null };

/** The log is written after the response is sent: poll briefly for the row. */
async function waitForLog(where: (rows: LogRow[]) => LogRow | undefined, email: string) {
  for (let i = 0; i < 40; i++) {
    const rows = await sql<LogRow[]>`
      select l.action, l.ok, l.actor_id, l.actor_email, l.summary, l.ip, l.user_agent
      from public.audit_logs l
      where l.actor_email = ${email} or l.actor_id = (select id from auth.users where email = ${email})
      order by l.created_at desc`;
    const hit = where(rows);
    if (hit) return hit;
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`No matching audit row for ${email}`);
}

test("audit log: sign-ups, failed codes, sign-outs, admin changes, users and activity pages", async ({ page, browser }) => {
  test.setTimeout(180_000);
  const studentEmail = uniqueEmail("audit-student");
  const adminEmail = uniqueEmail("audit-admin");

  // A brand-new student: one wrong code (logged as a failure), then the right one (logged as a sign-up).
  const studentCtx = await browser.newContext({ ...test.info().project.use });
  const student = await studentCtx.newPage();
  await student.goto("/login");
  const started = Date.now();
  await student.getByLabel("Email address").fill(studentEmail);
  await student.getByRole("button", { name: "Email me a code" }).click();
  await expect(student.getByRole("heading", { name: "Check your email" })).toBeVisible();
  const code = await latestOtp(studentEmail, started);
  await student.getByLabel("Sign-in code").fill(code === "000000" ? "111111" : "000000");
  await student.getByRole("button", { name: "Verify and sign in" }).click();
  await expect(student.getByText(/incorrect or has expired/)).toBeVisible();
  await student.getByLabel("Sign-in code").fill(code);
  await student.getByRole("button", { name: "Verify and sign in" }).click();
  await student.waitForURL((u) => !u.pathname.startsWith("/login"));

  await waitForLog((rows) => rows.find((r) => r.action === "auth.code_requested" && r.ok), studentEmail);
  const failed = await waitForLog((rows) => rows.find((r) => r.action === "auth.sign_in" && !r.ok), studentEmail);
  expect(failed.actor_id).toBeNull();
  const signUp = await waitForLog((rows) => rows.find((r) => r.action === "auth.sign_up"), studentEmail);
  expect(signUp.actor_id).toBeTruthy();
  expect(signUp.user_agent).toBeTruthy();

  // The log can't be edited.
  await expect(sql`update public.audit_logs set summary = 'tampered' where actor_email = ${studentEmail}`).rejects.toThrow(/append-only/);

  // Students can't see the admin pages.
  expect((await student.goto("/admin/users"))?.status()).toBe(404);
  expect((await student.goto("/admin/activity"))?.status()).toBe(404);
  expect((await student.goto("/admin/activity/export"))?.status()).toBe(404);

  // The student signs out: logged too.
  await student.goto("/account");
  await student.locator("main").getByRole("button", { name: "Sign out" }).click();
  await student.waitForURL((u) => u.pathname === "/");
  await waitForLog((rows) => rows.find((r) => r.action === "auth.sign_out"), studentEmail);
  await studentCtx.close();

  // Signing straight back in (another device) is a sign-in, not a second sign-up.
  const againCtx = await browser.newContext({ ...test.info().project.use });
  await signIn(await againCtx.newPage(), studentEmail, "/");
  await waitForLog((rows) => rows.find((r) => r.action === "auth.sign_in" && r.ok), studentEmail);
  const [{ n: signUps }] = await sql<{ n: number }[]>`
    select count(*)::int as n from public.audit_logs where action = 'auth.sign_up' and actor_email = ${studentEmail}`;
  expect(signUps).toBe(1);
  await againCtx.close();

  // Admin: signs in a second time after being made admin (so this is a plain sign-in, not a sign-up).
  await signIn(page, adminEmail, "/");
  execFileSync("pnpm", ["-s", "db:make-admin", adminEmail], { stdio: "pipe", shell: true });

  // Users list: the new student is there, with the stats tiles.
  await page.goto(`/admin/users?q=${encodeURIComponent(studentEmail)}`);
  await expect(page.getByRole("heading", { name: "Users" })).toBeVisible();
  await expect(page.getByText("Registered", { exact: true }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: studentEmail })).toBeVisible();
  await expectNoHorizontalScroll(page);

  // The user's page: their sign-up, the failed code and a signed-in device.
  await page.getByRole("link", { name: studentEmail }).click();
  await expect(page.getByRole("heading", { name: studentEmail })).toBeVisible();
  await expect(page.getByText(/New account registered/)).toBeVisible();
  await expect(page.getByText("Wrong or expired sign-in code")).toBeVisible();
  await expect(page.getByText(/on Android|Unknown device|Chrome/).first()).toBeVisible();
  await expectNoHorizontalScroll(page);

  // An admin change is logged with the admin as the actor.
  await page.goto("/admin/settings");
  await page.getByRole("button", { name: "Save key dates" }).click();
  await waitForLog((rows) => rows.find((r) => r.action === "admin.settings.update"), adminEmail);

  // Activity page: filters, failures, and the admin's own entry.
  await page.goto("/admin/activity?category=admin");
  await expect(page.getByRole("heading", { name: "Activity log" })).toBeVisible();
  await expect(page.getByText("Updated the key dates").first()).toBeVisible();
  await page.goto(`/admin/activity?outcome=failed&q=${encodeURIComponent(studentEmail)}`);
  await expect(page.getByText("Wrong or expired sign-in code")).toBeVisible();
  await expectNoHorizontalScroll(page);

  // CSV export works and is itself logged.
  const res = await page.request.get(`/admin/activity/export?q=${encodeURIComponent(studentEmail)}`);
  expect(res.status()).toBe(200);
  const csv = await res.text();
  expect(csv).toContain("auth.sign_up");
  expect(csv).toContain(studentEmail);
  await waitForLog((rows) => rows.find((r) => r.action === "admin.audit.export"), adminEmail);
});
