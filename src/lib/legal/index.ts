import "server-only";

import { eq } from "drizzle-orm";
import { unstable_cache } from "next/cache";
import { getDb, isDbConfigured, schema as s } from "@/db";
import { CONTENT_TAG } from "@/lib/content";
import { pgCode } from "@/lib/db-errors";
import { takesPayments } from "@/lib/payments";
import { POLICY_SLUGS, policyDefaults, type PolicySlug } from "./defaults";

export type Policy = {
  slug: PolicySlug;
  label: string;
  intro: string;
  /** With its [payments] markers: run it through applyPayments before showing it. */
  bodyMd: string;
  /** ISO date or timestamp. */
  updated: string;
  /** Saved in the admin, rather than the built-in text. */
  edited: boolean;
};

/** The saved row, straight from the database, or null when the built-in text is in use. */
export async function readSavedPolicy(slug: PolicySlug) {
  if (!isDbConfigured) return null;
  try {
    const [row] = await getDb()
      .select({ intro: s.policies.intro, bodyMd: s.policies.bodyMd, updatedAt: s.policies.updatedAt })
      .from(s.policies)
      .where(eq(s.policies.slug, slug));
    return row ? { intro: row.intro, bodyMd: row.bodyMd, updated: row.updatedAt.toISOString() } : null;
  } catch (err) {
    // Deployed before its migration ran (undefined_table): the built-in text still shows.
    if (pgCode(err) === "42P01") return null;
    throw err;
  }
}

const cachedPolicy = unstable_cache(readSavedPolicy, ["policy"], { tags: [CONTENT_TAG], revalidate: 3600 });

function withDefault(slug: PolicySlug, saved: Awaited<ReturnType<typeof readSavedPolicy>>): Policy {
  const { label, intro, bodyMd, updated } = policyDefaults[slug];
  return { slug, label, intro, bodyMd, updated, ...saved, edited: Boolean(saved) };
}

/** For the public page. */
export const getPolicy = async (slug: PolicySlug) => withDefault(slug, await cachedPolicy(slug));

/** For the admin: always fresh. */
export const getPolicyForEdit = async (slug: PolicySlug) => withDefault(slug, await readSavedPolicy(slug));

/** The policy pages to list (footer, sitemap, the pages themselves). No refund policy while nothing is sold. */
export async function getLegalPages() {
  const payments = await takesPayments();
  return POLICY_SLUGS.filter((slug) => payments || slug !== "refunds").map((slug) => ({
    href: `/${slug}`,
    label: policyDefaults[slug].label,
  }));
}

const dateFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" });
export const formatPolicyDate = (iso: string) => dateFmt.format(new Date(iso));
