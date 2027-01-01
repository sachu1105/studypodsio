import "server-only";

import { eq } from "drizzle-orm";
import { unstable_cache } from "next/cache";
import { getDb, isDbConfigured, schema as s } from "@/db";
import { readBannerOptions, type BannerOptions } from "@/lib/banner";
import { DEFAULT_LOOK, readLook, type BundleLook } from "@/lib/bundle-look";
import { CONTENT_TAG } from "@/lib/content";
import { pgCode } from "@/lib/db-errors";
import { readHomeCopy, type HomeCopy } from "@/lib/home-copy";

/*
 * Wording and looks set in the admin. Read apart from prices and settings, so that if this is deployed before its
 * migration (undefined_column) the site keeps its original look instead of failing.
 */
const cacheOpts = { tags: [CONTENT_TAG], revalidate: 3600 };

async function orOriginal<T>(read: () => Promise<T>, original: T) {
  if (!isDbConfigured) return original;
  try {
    return await read();
  } catch (err) {
    if (pgCode(err) === "42703") return original;
    throw err;
  }
}

/** What the admin wrote for the home page; "" where the original shows. */
export const getHomeCopy = unstable_cache(
  () =>
    orOriginal<HomeCopy>(async () => {
      const [row] = await getDb().select({ copy: s.siteSettings.homeCopy }).from(s.siteSettings).where(eq(s.siteSettings.id, 1));
      return readHomeCopy(row?.copy);
    }, readHomeCopy({})),
  ["home-copy"],
  cacheOpts,
);

/** What the announcement shows, its link and its last day, straight from the database: for the admin form. */
export const readSavedBanner = () =>
  orOriginal<BannerOptions>(async () => {
    const [row] = await getDb().select({ banner: s.siteSettings.banner }).from(s.siteSettings).where(eq(s.siteSettings.id, 1));
    return readBannerOptions(row?.banner);
  }, readBannerOptions({}));
export const getBannerOptions = unstable_cache(readSavedBanner, ["banner-options"], cacheOpts);

const getLooks = unstable_cache(
  () =>
    orOriginal<Record<string, unknown>>(async () => {
      const rows = await getDb().select({ id: s.bundles.id, look: s.bundles.look }).from(s.bundles);
      return Object.fromEntries(rows.map((r) => [r.id, r.look]));
    }, {}),
  ["bundle-looks"],
  cacheOpts,
);

export async function getBundleLook(id: string): Promise<BundleLook> {
  const saved = (await getLooks())[id];
  return saved ? readLook(saved) : DEFAULT_LOOK;
}
