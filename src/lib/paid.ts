import "server-only";

import { eq } from "drizzle-orm";
import { unstable_cache } from "next/cache";
import { getDb, isDbConfigured, schema as s } from "@/db";
import { getUser } from "@/lib/auth";
import type { BundleItem, ItemKind } from "@/lib/bundle-items";
import { CONTENT_TAG } from "@/lib/content";
import { pgCode } from "@/lib/db-errors";
import { userHasBundle } from "@/lib/tests";

/** The bundle someone needs to buy to open a page. */
export type Lock = { id: string; title: string; priceInr: number };

/** Items in a bundle that is on sale. A bundle that is "free for now" locks nothing. */
export const getPaidItems = unstable_cache(
  async (): Promise<(BundleItem & { bundle: Lock })[]> => {
    if (!isDbConfigured) return [];
    try {
      return await getDb()
        .select({
          kind: s.bundleItems.kind,
          ref: s.bundleItems.ref,
          bundle: { id: s.bundles.id, title: s.bundles.title, priceInr: s.bundles.priceInr },
        })
        .from(s.bundleItems)
        .innerJoin(s.bundles, eq(s.bundles.id, s.bundleItems.bundleId))
        .where(eq(s.bundles.isActive, true))
        .orderBy(s.bundleItems.kind, s.bundleItems.ref);
    } catch (err) {
      // Deployed before its migration: nothing can be for sale yet.
      if (pgCode(err) === "42P01") return [];
      throw err;
    }
  },
  ["paid-items"],
  { tags: [CONTENT_TAG], revalidate: 3600 },
);

/**
 * Null when this visitor may read it: it is free, or they own its bundle. Reads the session only for paid items, but
 * pages that call it must be dynamic, since an admin can put them on sale at any time.
 */
export async function getLock(kind: ItemKind, ref = ""): Promise<Lock | null> {
  const paid = (await getPaidItems()).find((i) => i.kind === kind && i.ref === ref);
  if (!paid) return null;
  const user = await getUser();
  return user && (await userHasBundle(user.id, paid.bundle.id)) ? null : paid.bundle;
}
