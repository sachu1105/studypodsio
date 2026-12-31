import "server-only";

import { getUser } from "@/lib/auth";
import type { BundleLook } from "@/lib/bundle-look";
import { contentsLine, getBundlePage } from "@/lib/bundles";
import { getBundleLook } from "@/lib/looks";
import type { Lock } from "@/lib/paid";
import { activeCheckout, type Checkout } from "@/lib/payments";

/** All the payment pop-up needs to sell one bundle. */
export type Offer = {
  id: string;
  title: string;
  priceInr: number;
  compareAtInr: number | null;
  contents: string;
  hasPapers: boolean;
  hasNews: boolean;
  look: BundleLook;
  checkout: Checkout;
  signedIn: boolean;
};

/** The offers behind a page's locks, for UnlockProvider. Nothing is read when nothing is locked. */
export async function getOffers(...locks: (Lock | null)[]): Promise<Offer[]> {
  const ids = [...new Set(locks.flatMap((l) => (l ? [l.id] : [])))];
  if (ids.length === 0) return [];
  const [user, checkout] = await Promise.all([getUser(), activeCheckout()]);
  const offers = await Promise.all(
    ids.map(async (id): Promise<Offer | null> => {
      const [bundle, look] = await Promise.all([getBundlePage(id), getBundleLook(id)]);
      if (!bundle) return null;
      return {
        id,
        title: bundle.title,
        priceInr: bundle.priceInr,
        compareAtInr: bundle.compareAtInr,
        contents: `${contentsLine(bundle)}.`,
        hasPapers: bundle.papers.length > 0,
        hasNews: bundle.extras.length > 0,
        look,
        checkout,
        signedIn: Boolean(user),
      };
    }),
  );
  return offers.filter((o) => o !== null);
}
