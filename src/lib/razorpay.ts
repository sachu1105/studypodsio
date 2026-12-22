import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";
import { and, eq, ne } from "drizzle-orm";
import { getDb, schema as s } from "@/db";
import { publicEnv } from "@/lib/env";
import { isUniqueViolation } from "@/lib/admin/action";
import { serverEnv } from "@/lib/server-env";

/**
 * Razorpay integration without the SDK: one REST call (create order) and two HMAC checks.
 *
 * Flow:
 *  1. Server creates an order (amount fixed server-side from the bundle price) and a `created` purchase row.
 *  2. Browser opens Checkout with the order id. On success it posts back {order, payment, signature}.
 *  3. Server verifies that signature and marks the purchase paid (fast path, so the user sees it unlock now).
 *  4. The webhook (payment.captured / order.paid) is the source of truth: it marks paid even if step 3 never
 *     happened (tab closed, network drop). Both paths are idempotent.
 */

export function isRazorpayConfigured() {
  return Boolean(publicEnv.NEXT_PUBLIC_RAZORPAY_KEY_ID && serverEnv.RAZORPAY_KEY_SECRET);
}

function hmacHex(secret: string, payload: string) {
  return createHmac("sha256", secret).update(payload).digest("hex");
}

function safeEqualHex(expected: string, received: string) {
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(received, "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Checkout handler signature: HMAC_SHA256(order_id + "|" + payment_id, key_secret). */
export function verifyCheckoutSignature(orderId: string, paymentId: string, signature: string) {
  const secret = serverEnv.RAZORPAY_KEY_SECRET;
  if (!secret) return false;
  return safeEqualHex(hmacHex(secret, `${orderId}|${paymentId}`), signature);
}

/** Webhook signature: HMAC_SHA256(raw request body, webhook secret). */
export function verifyWebhookSignature(rawBody: string, signature: string | null) {
  const secret = serverEnv.RAZORPAY_WEBHOOK_SECRET;
  if (!secret || !signature) return false;
  return safeEqualHex(hmacHex(secret, rawBody), signature);
}

/** Calls a cheap authenticated endpoint to prove the keys work. */
export async function pingRazorpay(): Promise<{ ok: boolean; message: string }> {
  const keyId = publicEnv.NEXT_PUBLIC_RAZORPAY_KEY_ID;
  const secret = serverEnv.RAZORPAY_KEY_SECRET;
  if (!keyId || !secret) return { ok: false, message: "Keys are missing." };
  try {
    const res = await fetch("https://api.razorpay.com/v1/orders?count=1", {
      headers: { Authorization: `Basic ${Buffer.from(`${keyId}:${secret}`).toString("base64")}` },
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    if (res.ok) return { ok: true, message: "Connected. Razorpay accepted the keys." };
    if (res.status === 401) return { ok: false, message: "Razorpay rejected the keys. Check the Key ID and Key Secret pair." };
    return { ok: false, message: `Razorpay answered ${res.status}. Try again in a minute.` };
  } catch {
    return { ok: false, message: "Couldn't reach Razorpay. Check the server's internet connection." };
  }
}

type RazorpayOrder = { id: string; amount: number; currency: string; status: string };

export async function createRazorpayOrder(input: {
  amountPaise: number;
  receipt: string;
  notes: Record<string, string>;
}): Promise<RazorpayOrder> {
  const keyId = publicEnv.NEXT_PUBLIC_RAZORPAY_KEY_ID;
  const secret = serverEnv.RAZORPAY_KEY_SECRET;
  if (!keyId || !secret) throw new Error("Razorpay is not configured.");

  const res = await fetch("https://api.razorpay.com/v1/orders", {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${keyId}:${secret}`).toString("base64")}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      amount: input.amountPaise,
      currency: "INR",
      receipt: input.receipt.slice(0, 40),
      notes: input.notes,
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    console.error("Razorpay order creation failed", res.status, body.slice(0, 500));
    throw new Error("Could not start the payment. Please try again.");
  }
  return (await res.json()) as RazorpayOrder;
}

export type MarkPaidResult = "paid" | "already_paid" | "not_found" | "amount_mismatch" | "duplicate";

/**
 * Marks the purchase for a Razorpay order as paid. Idempotent: safe to call from both the checkout callback
 * and the webhook, in any order, any number of times.
 */
export async function markOrderPaid(input: {
  orderId: string;
  paymentId: string;
  /** Paise, when known (webhook). Checked against what we charged. */
  amount?: number;
  /** Restrict to this user (checkout callback). */
  userId?: string;
}): Promise<MarkPaidResult> {
  const db = getDb();
  const where = input.userId
    ? and(eq(s.purchases.razorpayOrderId, input.orderId), eq(s.purchases.userId, input.userId))
    : eq(s.purchases.razorpayOrderId, input.orderId);

  const [purchase] = await db
    .select({ id: s.purchases.id, status: s.purchases.status, amount: s.purchases.amount })
    .from(s.purchases)
    .where(where)
    .limit(1);
  if (!purchase) return "not_found";
  if (purchase.status === "paid") return "already_paid";
  if (input.amount !== undefined && input.amount !== purchase.amount) {
    console.error("Razorpay amount mismatch", { orderId: input.orderId, expected: purchase.amount, got: input.amount });
    return "amount_mismatch";
  }

  try {
    const updated = await db
      .update(s.purchases)
      .set({ status: "paid", razorpayPaymentId: input.paymentId, updatedAt: new Date() })
      .where(and(eq(s.purchases.id, purchase.id), ne(s.purchases.status, "paid")))
      .returning({ id: s.purchases.id });
    return updated.length ? "paid" : "already_paid";
  } catch (error) {
    // The user already owns this bundle through another order (paid twice in two tabs).
    // Keep the money trail visible for a refund instead of failing silently.
    if (isUniqueViolation(error)) {
      await db
        .update(s.purchases)
        .set({
          razorpayPaymentId: input.paymentId,
          note: "Duplicate payment: bundle already owned. Refund this payment.",
          updatedAt: new Date(),
        })
        .where(eq(s.purchases.id, purchase.id));
      console.error("Duplicate Razorpay payment for an owned bundle", input);
      return "duplicate";
    }
    throw error;
  }
}

export async function markOrderFailed(orderId: string, reason?: string) {
  await getDb()
    .update(s.purchases)
    .set({ status: "failed", note: reason?.slice(0, 300) ?? null, updatedAt: new Date() })
    .where(and(eq(s.purchases.razorpayOrderId, orderId), eq(s.purchases.status, "created")));
}

export async function markPaymentRefunded(paymentId: string) {
  await getDb()
    .update(s.purchases)
    .set({ status: "refunded", updatedAt: new Date() })
    .where(and(eq(s.purchases.razorpayPaymentId, paymentId), eq(s.purchases.status, "paid")));
}
