"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { FlaskConical, Loader2, Lock } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { completeDemoPurchase, confirmCheckoutPayment, createCheckoutOrder } from "@/lib/actions/payments";

type RazorpaySuccess = { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string };
type RazorpayFailure = { error?: { description?: string } };
type RazorpayInstance = { open(): void; on(event: "payment.failed", cb: (r: RazorpayFailure) => void): void };
type RazorpayCtor = new (options: Record<string, unknown>) => RazorpayInstance;

declare global {
  interface Window {
    Razorpay?: RazorpayCtor;
  }
}

const CHECKOUT_SRC = "https://checkout.razorpay.com/v1/checkout.js";
let scriptPromise: Promise<RazorpayCtor> | null = null;

/** Loads Checkout once, on first click, so the bundle page stays light. */
function loadCheckout(): Promise<RazorpayCtor> {
  if (window.Razorpay) return Promise.resolve(window.Razorpay);
  scriptPromise ??= new Promise<RazorpayCtor>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = CHECKOUT_SRC;
    script.async = true;
    script.onload = () => (window.Razorpay ? resolve(window.Razorpay) : reject(new Error("Checkout unavailable")));
    script.onerror = () => {
      scriptPromise = null;
      script.remove();
      reject(new Error("Couldn't load the payment window. Check your connection and try again."));
    };
    document.head.appendChild(script);
  });
  return scriptPromise;
}

type BuyButtonProps = {
  bundleId: string;
  bundleTitle: string;
  priceInr: number;
  checkout: "demo" | "razorpay";
  /** The page to open once it is bought; null stays on this one. */
  after: string | null;
  /** For a pop-up holding this button: called when the payment window takes over, or when it is bought. */
  onHandOver?: () => void;
  className?: string;
};

export function BuyButton({ checkout, ...props }: BuyButtonProps) {
  return checkout === "demo" ? <DemoBuyButton {...props} /> : <RazorpayBuyButton {...props} />;
}

/** Stands in for Razorpay while the admin has payments set to "demo". No money moves. */
function DemoBuyButton({ bundleId, bundleTitle, priceInr, after, onHandOver, className }: Omit<BuyButtonProps, "checkout">) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [paying, setPaying] = useState(false);

  async function pay() {
    setPaying(true);
    const result = await completeDemoPurchase(bundleId).catch(() => ({ ok: false, message: "Something went wrong. Please try again." }));
    setPaying(false);
    if (!result.ok) {
      toast.error(result.message);
      return;
    }
    setOpen(false);
    onHandOver?.();
    toast.success(result.message);
    if (after) router.push(after);
    router.refresh();
  }

  return (
    <>
      <Button size="lg" className={className ?? "w-full sm:w-auto sm:px-10"} onClick={() => setOpen(true)}>
        <Lock aria-hidden="true" /> Buy for ₹{priceInr}
      </Button>
      <Dialog open={open} onOpenChange={(o) => !paying && setOpen(o)}>
        <DialogContent>
          <div>
            <p className="inline-flex items-center gap-1.5 rounded-full bg-warning-soft px-2.5 py-1 text-xs font-medium text-warning-soft-foreground">
              <FlaskConical className="size-3.5" aria-hidden="true" /> Demo checkout
            </p>
            <DialogTitle className="mt-3">{bundleTitle}</DialogTitle>
            <DialogDescription className="mt-1 text-sm">
              This site is in demo mode. Paying here unlocks the bundle without charging any money.
            </DialogDescription>
          </div>
          <div className="flex items-baseline justify-between rounded-xl bg-subtle px-4 py-3">
            <span className="text-sm text-muted-foreground">Amount</span>
            <span className="text-2xl font-semibold tracking-tight tabular-nums">₹{priceInr}</span>
          </div>
          <div className="grid gap-2">
            <Button size="lg" onClick={pay} disabled={paying} aria-busy={paying}>
              {paying && <Loader2 className="animate-spin" aria-hidden="true" />}
              {paying ? "Processing…" : `Pay ₹${priceInr} (demo)`}
            </Button>
            <Button
              variant="ghost"
              disabled={paying}
              onClick={() => toast.error("Payment failed. You have not been charged. (Simulated failure)")}
            >
              Simulate a failed payment
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

function RazorpayBuyButton({ bundleId, priceInr, after, onHandOver, className }: Omit<BuyButtonProps, "checkout">) {
  const router = useRouter();
  const [phase, setPhase] = useState<"idle" | "starting" | "open" | "confirming">("idle");

  async function buy() {
    setPhase("starting");
    try {
      const [Razorpay, order] = await Promise.all([loadCheckout(), createCheckoutOrder(bundleId)]);
      if (!order.ok) {
        toast.error(order.message);
        if (order.owned) router.refresh();
        setPhase("idle");
        return;
      }

      const rzp = new Razorpay({
        key: order.keyId,
        order_id: order.orderId,
        amount: order.amount,
        currency: order.currency,
        name: "StudyPods",
        description: order.bundleTitle,
        prefill: order.prefill,
        theme: { color: "#007750" }, // --primary (light) as hex: Checkout doesn't accept oklch
        modal: { ondismiss: () => setPhase("idle"), confirm_close: true },
        handler: async (res: RazorpaySuccess) => {
          setPhase("confirming");
          // The button may be gone with its pop-up, so say it here too.
          const id = onHandOver && toast.loading("Confirming payment…");
          const result = await confirmCheckoutPayment({
            orderId: res.razorpay_order_id,
            paymentId: res.razorpay_payment_id,
            signature: res.razorpay_signature,
          }).catch(() => ({ ok: false, message: "Payment received. It will unlock in a minute: refresh to check." }));
          if (result.ok) {
            toast.success(result.message, { id });
            if (after) router.push(after);
            router.refresh();
          } else {
            toast.error(result.message, { id });
            setPhase("idle");
          }
        },
      });
      rzp.on("payment.failed", (r) => {
        toast.error(r.error?.description || "Payment failed. You have not been charged.");
      });
      setPhase("open");
      if (onHandOver) {
        // An open pop-up keeps focus and taps to itself, so Razorpay's window can't be used until it has closed.
        onHandOver();
        await new Promise((done) => setTimeout(done, 300));
      }
      rzp.open();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Something went wrong. Please try again.");
      setPhase("idle");
    }
  }

  const busy = phase !== "idle";
  return (
    <Button size="lg" className={className ?? "w-full sm:w-auto sm:px-10"} onClick={buy} disabled={busy} aria-busy={busy}>
      {busy ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Lock aria-hidden="true" />}
      {phase === "confirming" ? "Confirming payment…" : busy ? "Opening checkout…" : `Buy for ₹${priceInr}`}
    </Button>
  );
}
