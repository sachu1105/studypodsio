import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import postgres from "postgres";
import { expectNoHorizontalScroll, signIn, uniqueEmail } from "./helpers";
import { E2E_WEBHOOK_SECRET } from "../playwright.config";

/**
 * Razorpay without Razorpay: we create the `created` purchase row exactly as createCheckoutOrder does, then
 * drive the webhook (the source of truth) with correctly and incorrectly signed events.
 */

function databaseUrl() {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  const env = readFileSync(".env.local", "utf8");
  return /^DATABASE_URL=(.+)$/m.exec(env)?.[1]?.trim() ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
}

const sql = postgres(databaseUrl(), { max: 1, prepare: false });
test.afterAll(() => sql.end());

const BUNDLE = "Previous Year Questions Pack (sample)";

/** The newest published paper in the sample bundle (the seed puts the 2024 descriptive paper there). */
async function paidPaper() {
  const [row] = await sql<{ id: string; year: number; type: "objective" | "descriptive"; bundle_id: string }[]>`
    select p.id, p.year, p.paper_type as type, b.id as bundle_id
    from public.pyq_papers p join public.bundles b on b.id = p.bundle_id
    where b.title = ${BUNDLE} and p.access = 'bundle' and p.is_published
    order by p.year desc limit 1`;
  if (!row) throw new Error(`No published paper in "${BUNDLE}"`);
  return row;
}

function sign(body: string, secret = E2E_WEBHOOK_SECRET) {
  return createHmac("sha256", secret).update(body).digest("hex");
}

function capturedEvent(orderId: string, paymentId: string, amount: number) {
  return JSON.stringify({
    entity: "event",
    event: "payment.captured",
    payload: { payment: { entity: { id: paymentId, order_id: orderId, amount, status: "captured", currency: "INR" } } },
  });
}

test("bundle page, webhook signature, idempotent unlock and refund", async ({ page, request }) => {
  test.setTimeout(150_000);
  const email = uniqueEmail("payer");
  const stamp = Date.now();
  const orderId = `order_e2e${stamp}`;
  const paymentId = `pay_e2e${stamp}`;

  const paper = await paidPaper();
  await signIn(page, email, "/pyq");

  // The paid paper is locked and links to its bundle.
  const year = page.getByRole("region", { name: String(paper.year), exact: true });
  const unlock = year.locator(`a[href="/bundles/${paper.bundle_id}"]`).first();
  // A year whose two papers share a bundle shows one "Unlock both for ₹…" button for the pair.
  await expect(unlock).toHaveText(/Unlock.* for ₹/);
  await unlock.click();
  await expect(page.getByRole("heading", { level: 1, name: BUNDLE })).toBeVisible();
  await expect(page.locator(`a[href="/pyq/${paper.year}-${paper.type}"]`).first()).toBeVisible();
  await expectNoHorizontalScroll(page);

  // Bundles listing.
  await page.goto("/bundles");
  await expect(page.getByRole("heading", { name: BUNDLE })).toBeVisible();
  await expectNoHorizontalScroll(page);

  // A pending order, as createCheckoutOrder would record it.
  const [{ user_id, bundle_id, price_inr }] = await sql<{ user_id: string; bundle_id: string; price_inr: number }[]>`
    select u.id as user_id, b.id as bundle_id, b.price_inr
    from auth.users u, public.bundles b
    where u.email = ${email} and b.title = ${BUNDLE}`;
  const amount = price_inr * 100;
  await sql`insert into public.purchases (user_id, bundle_id, method, razorpay_order_id, status, amount)
            values (${user_id}, ${bundle_id}, 'razorpay', ${orderId}, 'created', ${amount})`;

  const post = (body: string, signature: string | null) =>
    request.post("/api/razorpay/webhook", {
      data: body,
      headers: { "content-type": "application/json", ...(signature ? { "x-razorpay-signature": signature } : {}) },
    });

  // Forged or unsigned events are rejected.
  const good = capturedEvent(orderId, paymentId, amount);
  expect((await post(good, null)).status()).toBe(400);
  expect((await post(good, sign(good, "wrong-secret"))).status()).toBe(400);
  expect((await post(good, sign(good + " "))).status()).toBe(400);

  // Correctly signed but the wrong amount: not unlocked.
  const short = capturedEvent(orderId, paymentId, amount - 100);
  const shortRes = await post(short, sign(short));
  expect(shortRes.status()).toBe(200);
  expect(await shortRes.json()).toMatchObject({ result: "amount_mismatch" });

  // The real event unlocks, and a retry is a no-op.
  const res = await post(good, sign(good));
  expect(await res.json()).toMatchObject({ result: "paid" });
  const retry = await post(good, sign(good));
  expect(await retry.json()).toMatchObject({ result: "already_paid" });

  // Unknown orders are acknowledged (so Razorpay stops retrying) but change nothing.
  const stray = capturedEvent(`order_unknown${stamp}`, `pay_unknown${stamp}`, amount);
  expect(await (await post(stray, sign(stray))).json()).toMatchObject({ result: "not_found" });

  await page.goto("/pyq");
  await expect(year.getByText("Unlocked", { exact: true }).first()).toBeVisible();
  await expect(year.locator(`a[href="/bundles/${paper.bundle_id}"]`)).toHaveCount(0);
  await page.goto(`/bundles/${bundle_id}`);
  await expect(page.getByText("You own this bundle")).toBeVisible();
  await page.goto("/account");
  await expect(page.getByText(BUNDLE)).toBeVisible();

  // A full refund revokes access.
  const refund = JSON.stringify({
    entity: "event",
    event: "refund.processed",
    payload: {
      refund: { entity: { id: `rfnd_${stamp}`, payment_id: paymentId, amount } },
      payment: { entity: { id: paymentId, order_id: orderId, amount, status: "refunded" } },
    },
  });
  expect((await post(refund, sign(refund))).status()).toBe(200);
  const [{ status }] = await sql<{ status: string }[]>`select status from public.purchases where razorpay_order_id = ${orderId}`;
  expect(status).toBe("refunded");
  await page.goto("/pyq");
  await expect(year.locator(`a[href="/bundles/${paper.bundle_id}"]`).first()).toBeVisible();
});

test("demo checkout unlocks a bundle and is listed for the admin", async ({ page }) => {
  test.setTimeout(150_000);
  const [{ payment_mode: before }] = await sql<{ payment_mode: string }[]>`select payment_mode from public.site_settings where id = 1`;
  await sql`update public.site_settings set payment_mode = 'demo' where id = 1`;
  try {
    const email = uniqueEmail("demo-payer");
    const paper = await paidPaper();
    await signIn(page, email, "/pyq");
    const year = page.getByRole("region", { name: String(paper.year), exact: true });
    await year.locator(`a[href="/bundles/${paper.bundle_id}"]`).first().click();
    await expect(page.getByRole("heading", { level: 1, name: BUNDLE })).toBeVisible();
    await expect(page.getByText("Demo mode: no real payment is taken.")).toBeVisible();

    await page.getByRole("button", { name: /^Buy for ₹/ }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByText("Demo checkout")).toBeVisible();
    await dialog.getByRole("button", { name: /^Pay ₹\d+ \(demo\)$/ }).click();
    await expect(page.getByText(/Demo payment successful/)).toBeVisible();
    await page.waitForURL("**/pyq");
    await expect(year.getByText("Unlocked", { exact: true }).first()).toBeVisible();

    const [row] = await sql<{ method: string; status: string }[]>`
      select p.method, p.status from public.purchases p join auth.users u on u.id = p.user_id where u.email = ${email}`;
    expect(row).toEqual({ method: "demo", status: "paid" });
  } finally {
    await sql`update public.site_settings set payment_mode = ${before}::payment_mode where id = 1`;
  }
});
