import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getDb, schema as s } from "@/db";
import { audit } from "@/lib/audit";
import {
  markOrderFailed,
  markOrderPaid,
  markPaymentRefunded,
  verifyWebhookSignature,
} from "@/lib/razorpay";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Razorpay webhook: the source of truth for payment status.
 * Dashboard → Settings → Webhooks → URL https://<site>/api/razorpay/webhook, secret = RAZORPAY_WEBHOOK_SECRET,
 * events: payment.captured, order.paid, payment.failed, refund.processed.
 *
 * Every handler is idempotent (Razorpay retries and may deliver events out of order).
 * We answer 2xx for anything we understood or deliberately ignore, so Razorpay stops retrying;
 * 5xx only on our own failures, so it retries later.
 */

const paymentEntity = z.object({
  id: z.string(),
  order_id: z.string().nullish(),
  amount: z.number().int(),
  status: z.string().optional(),
  error_description: z.string().nullish(),
});

const eventSchema = z.object({
  event: z.string(),
  payload: z.object({
    payment: z.object({ entity: paymentEntity }).optional(),
    order: z.object({ entity: z.object({ id: z.string(), amount_paid: z.number().int().optional() }) }).optional(),
    refund: z.object({ entity: z.object({ payment_id: z.string(), amount: z.number().int() }) }).optional(),
  }),
});

/** The student behind an order or payment, so webhook events land on their timeline. */
async function buyerOf(by: { orderId?: string | null; paymentId?: string | null }) {
  const where = by.orderId
    ? eq(s.purchases.razorpayOrderId, by.orderId)
    : by.paymentId
      ? eq(s.purchases.razorpayPaymentId, by.paymentId)
      : null;
  if (!where) return null;
  try {
    const [row] = await getDb().select({ id: s.purchases.userId }).from(s.purchases).where(where).limit(1);
    return row ? { id: row.id, email: null } : null;
  } catch {
    return null;
  }
}

export async function POST(request: NextRequest) {
  const raw = await request.text();
  if (!verifyWebhookSignature(raw, request.headers.get("x-razorpay-signature"))) {
    await audit({ action: "payment.webhook", actor: null, ok: false, summary: "Rejected a webhook with a bad signature" });
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "Bad JSON" }, { status: 400 });
  }
  const parsed = eventSchema.safeParse(json);
  if (!parsed.success) return NextResponse.json({ ignored: true });

  const { event, payload } = parsed.data;
  const payment = payload.payment?.entity;

  try {
    switch (event) {
      case "payment.captured":
      case "order.paid": {
        const orderId = payment?.order_id ?? payload.order?.entity.id;
        if (!payment || !orderId) return NextResponse.json({ ignored: true });
        const result = await markOrderPaid({ orderId, paymentId: payment.id, amount: payment.amount });
        await audit({
          action: "payment.paid",
          actor: await buyerOf({ orderId }),
          ok: result === "paid" || result === "already_paid",
          target: { type: "order", id: orderId },
          summary: result === "paid" ? `Razorpay: payment of ₹${payment.amount / 100} captured` : `Razorpay ${event}: ${result}`,
          meta: { event, orderId, paymentId: payment.id, amount: payment.amount, result, via: "webhook" },
        });
        if (result === "paid") {
          revalidatePath("/pyq");
          revalidatePath("/account");
        }
        return NextResponse.json({ result });
      }
      case "payment.failed": {
        if (payment?.order_id) {
          await markOrderFailed(payment.order_id, payment.error_description ?? undefined);
          await audit({
            action: "payment.failed",
            actor: await buyerOf({ orderId: payment.order_id }),
            ok: false,
            target: { type: "order", id: payment.order_id },
            summary: `Razorpay: payment failed${payment.error_description ? `: ${payment.error_description}` : ""}`,
            meta: { orderId: payment.order_id, paymentId: payment.id, amount: payment.amount, via: "webhook" },
          });
        }
        return NextResponse.json({ result: "recorded" });
      }
      case "refund.processed": {
        // Full refunds revoke access. Partial refunds (goodwill) keep it.
        const refund = payload.refund?.entity;
        const full = Boolean(refund && payment && refund.amount >= payment.amount);
        if (refund && full) await markPaymentRefunded(refund.payment_id);
        if (refund) {
          await audit({
            action: "payment.refunded",
            actor: await buyerOf({ paymentId: refund.payment_id }),
            target: { type: "payment", id: refund.payment_id },
            summary: `Razorpay: ${full ? "full" : "partial"} refund of ₹${refund.amount / 100}${full ? ", access revoked" : ""}`,
            meta: { paymentId: refund.payment_id, amount: refund.amount, full, via: "webhook" },
          });
        }
        return NextResponse.json({ result: "recorded" });
      }
      default:
        return NextResponse.json({ ignored: true });
    }
  } catch (error) {
    console.error("Razorpay webhook failed", event, error);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
