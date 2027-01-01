import "server-only";

import { eq } from "drizzle-orm";
import { getDb, schema as s } from "@/db";
import type { PaymentMode } from "@/db/schema";
import { getSiteSettings } from "@/lib/content";
import { publicEnv } from "@/lib/env";
import { isRazorpayConfigured } from "@/lib/razorpay";
import { serverEnv } from "@/lib/server-env";

/**
 * Payment mode is chosen by the admin (Admin → Settings → Payments) and stored in site_settings.
 * Razorpay keys stay in environment variables: secrets never live in the database.
 *
 *   off       no buying; bundle pages say payments aren't available
 *   demo      a built-in checkout that unlocks without money (for trying the flow)
 *   razorpay  real Razorpay Checkout. rzp_test_ keys = Razorpay test mode, rzp_live_ keys = real money
 */
export async function getPaymentMode(): Promise<PaymentMode> {
  const [row] = await getDb()
    .select({ mode: s.siteSettings.paymentMode })
    .from(s.siteSettings)
    .where(eq(s.siteSettings.id, 1));
  return row?.mode ?? "razorpay";
}

export type Checkout = "demo" | "razorpay" | null;

/** What the Buy button should do right now, or null when students can't buy. */
export async function activeCheckout(): Promise<Checkout> {
  const mode = await getPaymentMode();
  if (mode === "demo") return "demo";
  if (mode === "razorpay" && isRazorpayConfigured()) return "razorpay";
  return null;
}

/**
 * Whether the site takes real money. The policy pages leave out payments and refunds until it does.
 * Cached with the site settings, so public pages stay static; changing the mode in Admin → Payments refreshes it.
 */
export async function takesPayments(): Promise<boolean> {
  return isRazorpayConfigured() && (await getSiteSettings()).paymentMode === "razorpay";
}

export type RazorpayKeyMode = "test" | "live" | "unknown";

export function razorpayStatus() {
  const keyId = publicEnv.NEXT_PUBLIC_RAZORPAY_KEY_ID ?? null;
  const keyMode: RazorpayKeyMode | null = !keyId
    ? null
    : keyId.startsWith("rzp_test_")
      ? "test"
      : keyId.startsWith("rzp_live_")
        ? "live"
        : "unknown";
  return {
    keyId: keyId ? `${keyId.slice(0, 13)}…${keyId.slice(-4)}` : null,
    keyMode,
    hasSecret: Boolean(serverEnv.RAZORPAY_KEY_SECRET),
    hasWebhookSecret: Boolean(serverEnv.RAZORPAY_WEBHOOK_SECRET),
    configured: isRazorpayConfigured(),
    webhookUrl: `${publicEnv.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "")}/api/razorpay/webhook`,
  };
}
