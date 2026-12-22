"use server";

import { and, desc, eq, gt } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb, schema as s } from "@/db";
import { audit, q } from "@/lib/audit";
import { getUser } from "@/lib/auth";
import { publicEnv } from "@/lib/env";
import { isUniqueViolation } from "@/lib/db-errors";
import { getPaymentMode } from "@/lib/payments";
import {
  createRazorpayOrder,
  isRazorpayConfigured,
  markOrderPaid,
  verifyCheckoutSignature,
} from "@/lib/razorpay";
import { userHasBundle } from "@/lib/tests";

export type CheckoutOrder =
  | {
      ok: true;
      keyId: string;
      orderId: string;
      amount: number;
      currency: "INR";
      bundleTitle: string;
      prefill: { name?: string; email?: string };
    }
  | { ok: false; message: string; owned?: boolean };

/** Creates a Razorpay order for a bundle. The amount always comes from the database, never the client. */
export async function createCheckoutOrder(bundleId: string): Promise<CheckoutOrder> {
  const id = z.uuid().safeParse(bundleId);
  if (!id.success) return { ok: false, message: "Unknown bundle." };

  const user = await getUser();
  if (!user) return { ok: false, message: "Please sign in to buy." };
  if ((await getPaymentMode()) !== "razorpay" || !isRazorpayConfigured()) {
    return { ok: false, message: "Payments are not set up yet." };
  }

  const db = getDb();
  const [bundle] = await db
    .select({ id: s.bundles.id, title: s.bundles.title, priceInr: s.bundles.priceInr })
    .from(s.bundles)
    .where(and(eq(s.bundles.id, id.data), eq(s.bundles.isActive, true)))
    .limit(1);
  if (!bundle) return { ok: false, message: "This bundle is not available." };
  if (await userHasBundle(user.id, bundle.id)) {
    return { ok: false, owned: true, message: "You already own this bundle." };
  }

  const amount = bundle.priceInr * 100;

  // Reuse a recent unpaid order for the same bundle and price (repeat taps, a dismissed checkout).
  // Razorpay orders stay payable until paid, so this avoids a pile of abandoned rows.
  const [recent] = await db
    .select({ orderId: s.purchases.razorpayOrderId })
    .from(s.purchases)
    .where(
      and(
        eq(s.purchases.userId, user.id),
        eq(s.purchases.bundleId, bundle.id),
        eq(s.purchases.status, "created"),
        eq(s.purchases.method, "razorpay"),
        eq(s.purchases.amount, amount),
        gt(s.purchases.createdAt, new Date(Date.now() - 60 * 60 * 1000)),
      ),
    )
    .orderBy(desc(s.purchases.createdAt))
    .limit(1);

  let orderId = recent?.orderId ?? null;
  if (!orderId) {
    let order;
    try {
      order = await createRazorpayOrder({
        amountPaise: amount,
        receipt: `sp_${Date.now().toString(36)}_${user.id.slice(0, 8)}`,
        notes: { user_id: user.id, bundle_id: bundle.id },
      });
    } catch (error) {
      await audit({
        action: "payment.checkout_started",
        ok: false,
        target: { type: "bundle", id: bundle.id },
        summary: `Couldn't create a Razorpay order for ${q(bundle.title)}`,
        meta: { amount, error: error instanceof Error ? error.message : String(error) },
      });
      return { ok: false, message: error instanceof Error ? error.message : "Could not start the payment." };
    }
    await db.insert(s.purchases).values({
      userId: user.id,
      bundleId: bundle.id,
      method: "razorpay",
      razorpayOrderId: order.id,
      status: "created",
      amount,
    });
    orderId = order.id;
  }
  await audit({
    action: "payment.checkout_started",
    target: { type: "bundle", id: bundle.id },
    summary: `Opened checkout for ${q(bundle.title)} (₹${bundle.priceInr})`,
    meta: { orderId, amount, reusedOrder: Boolean(recent?.orderId) },
  });

  const meta = user.user_metadata ?? {};
  const name = ((meta.full_name ?? meta.name) as string | undefined)?.trim();

  return {
    ok: true,
    keyId: publicEnv.NEXT_PUBLIC_RAZORPAY_KEY_ID!,
    orderId,
    amount,
    currency: "INR",
    bundleTitle: bundle.title,
    prefill: { name: name || undefined, email: user.email ?? undefined },
  };
}

const confirmSchema = z.object({
  orderId: z.string().min(1).max(64),
  paymentId: z.string().min(1).max(64),
  signature: z.string().regex(/^[a-f0-9]{64}$/),
});

/**
 * Fast path after Checkout succeeds: verify the signature and unlock immediately.
 * The webhook does the same thing independently, so a missed call here loses nothing.
 */
export async function confirmCheckoutPayment(
  input: z.input<typeof confirmSchema>,
): Promise<{ ok: boolean; message: string }> {
  const parsed = confirmSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Invalid payment response." };

  const user = await getUser();
  if (!user) return { ok: false, message: "Your session expired. Sign in again: your payment is safe." };

  const { orderId, paymentId, signature } = parsed.data;
  if (!verifyCheckoutSignature(orderId, paymentId, signature)) {
    await audit({
      action: "payment.confirmed",
      ok: false,
      target: { type: "order", id: orderId },
      summary: "Payment signature check failed",
      meta: { orderId, paymentId },
    });
    return { ok: false, message: "We couldn't verify this payment. If you were charged, it will unlock shortly." };
  }

  const result = await markOrderPaid({ orderId, paymentId, userId: user.id });
  revalidatePath("/pyq");
  revalidatePath("/account");
  await audit({
    action: "payment.confirmed",
    ok: result === "paid" || result === "already_paid" || result === "duplicate",
    target: { type: "order", id: orderId },
    summary:
      result === "paid" || result === "already_paid"
        ? "Payment confirmed at checkout, bundle unlocked"
        : result === "duplicate"
          ? "Paid for a bundle already owned (needs a refund)"
          : "Payment could not be matched to an order",
    meta: { orderId, paymentId, result },
  });

  switch (result) {
    case "paid":
    case "already_paid":
      return { ok: true, message: "Payment successful. Your papers are unlocked." };
    case "duplicate":
      return { ok: true, message: "You already owned this bundle. We'll refund this payment." };
    default:
      return { ok: false, message: "We couldn't match this payment. Contact support if it doesn't unlock soon." };
  }
}

/**
 * Demo checkout: unlocks a bundle without money. Only works while the admin has payments set to "demo",
 * so it can't be used once Razorpay (or "off") is chosen. Recorded with method "demo" so the admin can
 * tell these apart and remove them before going live.
 */
export async function completeDemoPurchase(bundleId: string): Promise<{ ok: boolean; message: string }> {
  const id = z.uuid().safeParse(bundleId);
  if (!id.success) return { ok: false, message: "Unknown bundle." };

  const user = await getUser();
  if (!user) return { ok: false, message: "Please sign in to buy." };
  if ((await getPaymentMode()) !== "demo") return { ok: false, message: "Demo checkout is turned off." };

  const db = getDb();
  const [bundle] = await db
    .select({ id: s.bundles.id, title: s.bundles.title, priceInr: s.bundles.priceInr })
    .from(s.bundles)
    .where(and(eq(s.bundles.id, id.data), eq(s.bundles.isActive, true)))
    .limit(1);
  if (!bundle) return { ok: false, message: "This bundle is not available." };

  try {
    await db.insert(s.purchases).values({
      userId: user.id,
      bundleId: bundle.id,
      method: "demo",
      status: "paid",
      amount: bundle.priceInr * 100,
      note: "Demo checkout: no money was charged.",
    });
  } catch (error) {
    if (isUniqueViolation(error)) return { ok: true, message: "You already own this bundle." };
    throw error;
  }
  await audit({
    action: "payment.demo_purchase",
    target: { type: "bundle", id: bundle.id },
    summary: `Unlocked ${q(bundle.title)} with demo checkout (no money)`,
    meta: { amount: bundle.priceInr * 100 },
  });
  revalidatePath("/pyq");
  revalidatePath("/account");
  return { ok: true, message: "Demo payment successful. Your papers are unlocked." };
}
