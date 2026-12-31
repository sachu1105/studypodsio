"use client";

import * as React from "react";
import Link from "next/link";
import { X } from "lucide-react";
import { BuyButton } from "@/components/bundles/buy-button";
import { PurchaseCard } from "@/components/bundles/purchase-card";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTitle } from "@/components/ui/dialog";
import type { Offer } from "@/lib/offers";

const CTA = "h-12 w-full rounded-full text-base shadow-lg shadow-primary/20";
/** Added to the address while someone signs in, so the pop-up is open again when they come back. */
const PARAM = "unlock";

type Open = (bundleId: string, after: string | null) => boolean;
const UnlockContext = React.createContext<Open>(() => false);

/** Holds the page's one payment pop-up. Any UnlockTrigger inside opens it. */
export function UnlockProvider({ offers, children }: { offers: Offer[]; children: React.ReactNode }) {
  const [shown, setShown] = React.useState<{ offer: Offer; after: string | null; back: string } | null>(null);
  const [open, setOpen] = React.useState(false);

  const show = React.useCallback<Open>(
    (bundleId, after) => {
      const offer = offers.find((o) => o.id === bundleId);
      if (!offer) return false;
      const back = new URL(window.location.href);
      back.searchParams.set(PARAM, bundleId);
      setShown({ offer, after, back: back.pathname + back.search });
      setOpen(true);
      return true;
    },
    [offers],
  );

  // Back from signing in: carry on where they left off.
  React.useEffect(() => {
    const url = new URL(window.location.href);
    const id = url.searchParams.get(PARAM);
    if (!id) return;
    url.searchParams.delete(PARAM);
    window.history.replaceState(window.history.state, "", url);
    show(id, null);
  }, [show]);

  return (
    <UnlockContext value={show}>
      {children}
      <Dialog open={open} onOpenChange={setOpen}>
        {shown && (
          <DialogContent hideClose aria-describedby={undefined} className="max-w-sm gap-0 rounded-[1.75rem] border-0 bg-card p-0">
            <DialogTitle className="sr-only">Unlock {shown.offer.title}</DialogTitle>
            <OfferCard {...shown} close={() => setOpen(false)} />
            <DialogClose className="absolute top-3 right-3 grid size-10 place-items-center rounded-full bg-black/45 text-white hover:bg-black/65">
              <X className="size-5" aria-hidden="true" />
              <span className="sr-only">Close</span>
            </DialogClose>
          </DialogContent>
        )}
      </Dialog>
    </UnlockContext>
  );
}

function OfferCard({ offer: o, after, back, close }: { offer: Offer; after: string | null; back: string; close: () => void }) {
  return (
    <>
      <PurchaseCard
        priceInr={o.priceInr}
        compareAtInr={o.compareAtInr}
        contents={o.contents}
        hasPapers={o.hasPapers}
        hasNews={o.hasNews}
        look={o.look}
        className="rounded-none border-0 shadow-none"
        footnote={
          o.checkout === "razorpay"
            ? "Secure payment by Razorpay · UPI, cards, net banking"
            : o.checkout === "demo"
              ? "Demo mode: no real payment is taken."
              : undefined
        }
        cta={
          !o.checkout ? (
            <p className="rounded-2xl bg-subtle p-4 text-sm text-muted-foreground">
              Online payments aren&apos;t available yet. Please check back soon.
            </p>
          ) : o.signedIn ? (
            <BuyButton
              checkout={o.checkout}
              bundleId={o.id}
              bundleTitle={o.title}
              priceInr={o.priceInr}
              after={after}
              onHandOver={close}
              className={CTA}
            />
          ) : (
            <Button asChild size="lg" className={CTA}>
              <Link href={`/login?next=${encodeURIComponent(back)}`}>Sign in to buy</Link>
            </Button>
          )
        }
      />
      <p className="px-6 pb-5 text-center text-sm text-muted-foreground">
        <Link href={`/bundles/${o.id}`} className="underline underline-offset-4 hover:text-foreground">
          See what&apos;s included
        </Link>
        {o.checkout === "razorpay" && (
          <>
            {" · "}
            <Link href="/terms" className="underline underline-offset-4 hover:text-foreground">
              Terms
            </Link>
            {" · "}
            <Link href="/refunds" className="underline underline-offset-4 hover:text-foreground">
              Refunds
            </Link>
          </>
        )}
      </p>
    </>
  );
}

type TriggerProps = Omit<React.ComponentProps<typeof Link>, "href"> & {
  /** The bundle to sell; without one this is an ordinary link. */
  bundleId?: string;
  /** Where the link goes by itself: in a new tab, or before the page is interactive. */
  href: string;
  /** The page to open once it is bought. Left out, the reader stays where they are. */
  after?: string;
};

/** A link that opens the payment pop-up instead. */
export function UnlockTrigger({ bundleId, href, after, onClick, ...props }: TriggerProps) {
  const show = React.useContext(UnlockContext);
  return (
    <Link
      href={href}
      aria-haspopup={bundleId ? "dialog" : undefined}
      onClick={(e) => {
        onClick?.(e);
        if (!bundleId || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        if (show(bundleId, after ?? null)) e.preventDefault();
      }}
      {...props}
    />
  );
}
