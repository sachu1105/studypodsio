"use server";

import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema as s } from "@/db";
import { paymentModeEnum } from "@/db/schema";
import { audit, q } from "@/lib/audit";
import { bundleLookSchema } from "@/lib/bundle-look";
import { syncPaperTest } from "@/lib/pyq-sync";
import { pingRazorpay, isRazorpayConfigured } from "@/lib/razorpay";
import {
  adminGuard,
  fail,
  formObject,
  invalid,
  isUniqueViolation,
  ok,
  refreshContent,
  zCheckbox,
  zInt,
  type ActionState,
} from "@/lib/admin/action";

const uuid = z.uuid();

const bundleSchema = z.object({
  id: uuid.optional().or(z.literal("").transform(() => undefined)),
  examId: uuid,
  title: z.string().trim().min(2, "Required.").max(200),
  description: z.string().trim().max(2000).default(""),
  priceInr: zInt(1, 100_000),
  compareAtInr: z.preprocess((v) => (v === "" || v == null ? null : v), zInt(1, 100_000).nullable()),
  isActive: zCheckbox,
  look: bundleLookSchema,
}).refine((b) => b.compareAtInr == null || b.compareAtInr > b.priceInr, {
  path: ["compareAtInr"],
  message: "Must be higher than the price, or leave it empty.",
});

/** The form names the look's fields "look.color"…, which is also how their errors come back. */
function splitLook(form: Record<string, FormDataEntryValue>) {
  const [look, fields] = [true, false].map((want) => Object.entries(form).filter(([k]) => k.startsWith("look.") === want));
  return { fields: Object.fromEntries(fields), look: Object.fromEntries(look.map(([k, v]) => [k.slice("look.".length), v])) };
}

export async function saveBundle(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await adminGuard();
  const { fields, look } = splitLook(formObject(formData));
  const parsed = bundleSchema.safeParse({ ...fields, look });
  if (!parsed.success) return invalid(parsed.error);
  const { id, ...values } = parsed.data;
  let savedId = id;
  if (id) await getDb().update(s.bundles).set(values).where(eq(s.bundles.id, id));
  else [{ id: savedId }] = await getDb().insert(s.bundles).values(values).returning({ id: s.bundles.id });
  await audit({
    action: id ? "admin.bundle.update" : "admin.bundle.create",
    target: { type: "bundle", id: savedId },
    summary: `${id ? "Updated" : "Created"} bundle ${q(values.title)} (₹${values.priceInr}${values.isActive ? "" : ", inactive"})`,
    meta: { priceInr: values.priceInr, compareAtInr: values.compareAtInr, isActive: values.isActive },
  });
  refreshContent("/admin/bundles", "/bundles", "/pyq");
  return ok(id ? "Bundle saved." : "Bundle created.");
}

/**
 * "Free for now": every paper in the bundle opens to all students and the bundle comes off sale.
 * The papers keep their bundle link, so "Put back on sale" restores both in one step.
 * Students who already bought the bundle keep their purchase either way.
 */
export async function setBundleFreeForNow(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await adminGuard();
  const id = uuid.safeParse(formData.get("id"));
  const free = formData.get("free") === "1";
  if (!id.success) return fail("Invalid request.");
  const db = getDb();
  const result = await db.transaction(async (tx) => {
    const [bundle] = await tx
      .update(s.bundles)
      .set({ isActive: !free })
      .where(eq(s.bundles.id, id.data))
      .returning({ title: s.bundles.title });
    if (!bundle) return null;
    const papers = await tx
      .update(s.pyqPapers)
      .set({ access: free ? "free" : "bundle" })
      .where(and(eq(s.pyqPapers.bundleId, id.data), eq(s.pyqPapers.access, free ? "bundle" : "free")))
      .returning({ id: s.pyqPapers.id });
    // Each paper's full timed test carries its own free/paid flag (used by the database's access rules).
    for (const p of papers) await syncPaperTest(tx, p.id);
    return { title: bundle.title, n: papers.length };
  });
  if (!result) return fail("Bundle not found.");
  const papersText = `${result.n} paper${result.n === 1 ? "" : "s"}`;
  await audit({
    action: "admin.bundle.update",
    target: { type: "bundle", id: id.data },
    summary: free
      ? `Made bundle ${q(result.title)} free for now (${papersText} opened, bundle off sale)`
      : `Put bundle ${q(result.title)} back on sale (${papersText} paid again)`,
    meta: { freeForNow: free, papers: result.n },
  });
  refreshContent("/admin/bundles", "/admin/pyq", "/pyq", "/pyq/analysis", "/bundles", "/");
  return ok(free ? `${papersText} free for everyone. Bundle is off sale.` : `${papersText} paid again. Bundle is on sale.`);
}

// ── Purchases ──────────────────────────────────────────────────────
const grantSchema = z.object({
  email: z.email("Enter the student's email.").trim().toLowerCase(),
  bundleId: uuid,
  note: z.string().trim().max(500).default(""),
});

/** Support tool: give a student access to a bundle without payment. */
export async function grantBundle(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const admin = await adminGuard();
  const parsed = grantSchema.safeParse(formObject(formData));
  if (!parsed.success) return invalid(parsed.error);
  const db = getDb();

  // The app's DB role can read auth.users (email lives there, not in profiles).
  const found = await db.execute<{ id: string }>(
    sql`select p.id from public.profiles p join auth.users u on u.id = p.id where lower(u.email) = ${parsed.data.email} limit 1`,
  );
  const userId = found[0]?.id;
  if (!userId) return fail("No student with that email. They need to sign in once first.", { email: "Not found." });

  let grantId: string | undefined;
  try {
    [{ id: grantId }] = await db.insert(s.purchases).values({
      userId,
      bundleId: parsed.data.bundleId,
      method: "manual",
      status: "paid",
      amount: 0,
      note: [`Granted by admin ${admin.id}`, parsed.data.note].filter(Boolean).join(" · "),
    }).returning({ id: s.purchases.id });
  } catch (err) {
    if (isUniqueViolation(err)) return fail("That student already has this bundle.");
    throw err;
  }
  const [bundle] = await db.select({ title: s.bundles.title }).from(s.bundles).where(eq(s.bundles.id, parsed.data.bundleId));
  await audit({
    action: "admin.purchase.grant",
    target: { type: "user", id: userId },
    summary: `Gave ${parsed.data.email} free access to ${q(bundle?.title)}`,
    meta: { purchaseId: grantId, bundleId: parsed.data.bundleId, note: parsed.data.note },
  });
  refreshContent("/admin/purchases");
  return ok(`Access granted to ${parsed.data.email}.`);
}

export async function revokePurchase(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await adminGuard();
  const id = uuid.safeParse(formData.get("id"));
  if (!id.success) return fail("Invalid request.");
  const [revoked] = await getDb()
    .update(s.purchases)
    .set({ status: "refunded", note: sql`coalesce(${s.purchases.note} || ' · ', '') || 'Access revoked by admin'` })
    .where(and(eq(s.purchases.id, id.data), eq(s.purchases.status, "paid")))
    .returning({ userId: s.purchases.userId, bundleId: s.purchases.bundleId, method: s.purchases.method, amount: s.purchases.amount });
  if (revoked) {
    await audit({
      action: "admin.purchase.revoke",
      target: { type: "user", id: revoked.userId },
      summary: "Revoked a student's bundle access",
      meta: { purchaseId: id.data, ...revoked },
    });
  }
  refreshContent("/admin/purchases");
  return ok("Access revoked.");
}

// ── Site settings ──────────────────────────────────────────────────
const settingsSchema = z.object({
  keyDatesMd: z.string().max(5000).default(""),
  announcement: z.string().trim().max(300, "Keep it under 300 characters.").default(""),
  announcementActive: zCheckbox,
});

export async function saveSettings(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await adminGuard();
  const parsed = settingsSchema.safeParse(formObject(formData));
  if (!parsed.success) return invalid(parsed.error);
  await getDb()
    .insert(s.siteSettings)
    .values({ id: 1, ...parsed.data })
    .onConflictDoUpdate({ target: s.siteSettings.id, set: parsed.data });
  await audit({
    action: "admin.settings.update",
    target: { type: "site_settings", id: "1" },
    summary: `Updated site settings${parsed.data.announcementActive ? " (announcement on)" : ""}`,
    meta: { announcement: parsed.data.announcement, announcementActive: parsed.data.announcementActive, keyDatesChars: parsed.data.keyDatesMd.length },
  });
  refreshContent("/", "/admin/settings");
  return ok("Settings saved. The site is updated.");
}

// ── Payments ───────────────────────────────────────────────────────
const paymentModeSchema = z.enum(paymentModeEnum.enumValues);

export async function setPaymentMode(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await adminGuard();
  const mode = paymentModeSchema.safeParse(formData.get("mode"));
  if (!mode.success) return fail("Pick a payment mode.");
  if (mode.data === "razorpay" && !isRazorpayConfigured()) {
    return fail("Add the Razorpay keys to the server first (see the steps below).");
  }
  await getDb()
    .insert(s.siteSettings)
    .values({ id: 1, paymentMode: mode.data })
    .onConflictDoUpdate({ target: s.siteSettings.id, set: { paymentMode: mode.data } });
  await audit({
    action: "admin.payments.mode",
    target: { type: "site_settings", id: "1" },
    summary: `Set payment mode to ${mode.data}`,
    meta: { mode: mode.data },
  });
  refreshContent("/admin/payments", "/admin/bundles");
  return ok(
    mode.data === "off"
      ? "Payments turned off. Students can't buy bundles."
      : mode.data === "demo"
        ? "Demo checkout is on. Buying unlocks bundles without money."
        : "Razorpay is on. Students now pay through Razorpay Checkout.",
  );
}

export async function checkRazorpayConnection(_prev: ActionState, _formData: FormData): Promise<ActionState> {
  await adminGuard();
  const result = await pingRazorpay();
  await audit({ action: "admin.payments.check", ok: result.ok, summary: `Checked the Razorpay connection: ${result.ok ? "working" : "failed"}`, meta: { message: result.message } });
  return result.ok ? ok(result.message) : fail(result.message);
}

export async function removeDemoPurchases(_prev: ActionState, _formData: FormData): Promise<ActionState> {
  await adminGuard();
  const removed = await getDb()
    .delete(s.purchases)
    .where(eq(s.purchases.method, "demo"))
    .returning({ id: s.purchases.id });
  await audit({ action: "admin.purchase.remove_demo", summary: `Removed ${removed.length} demo purchases`, meta: { count: removed.length } });
  refreshContent("/admin/payments", "/admin/purchases");
  return ok(removed.length ? `Removed ${removed.length} demo ${removed.length === 1 ? "purchase" : "purchases"}.` : "No demo purchases to remove.");
}
