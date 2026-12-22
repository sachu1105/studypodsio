import "server-only";

import { and, eq, gte, lte, sql } from "drizzle-orm";
import { revalidateTag } from "next/cache";
import { getDb, schema as s } from "@/db";
import { CONTENT_TAG } from "@/lib/content";
import { addDays, CA_TAG, formatWeekRange, mondayOf, previousWeek } from "@/lib/ca/constants";

/**
 * Weekly digest: the published items of one Monday–Sunday week (IST) on one page.
 * Idempotent: the digest is keyed by week_start. (Weekly quizzes were retired with the mock-test area.)
 */

export const AUTO_PUBLISH_MIN_ITEMS = 10;

export type DigestResult = {
  digestId: string;
  slug: string;
  weekStart: string;
  weekEnd: string;
  created: boolean;
  isPublished: boolean;
  itemCount: number;
  questionCount: number;
  testId: string | null;
  notes: string[];
};


export function digestTitle(weekStart: string, weekEnd: string) {
  return `Current affairs: ${formatWeekRange(weekStart, weekEnd)}`;
}

/**
 * Build (or rebuild) the digest for the week starting `weekStart` (any date: it is snapped to its Monday).
 * `autoPublish`: publish a newly created digest when it has at least AUTO_PUBLISH_MIN_ITEMS items (the cron).
 * A rebuild never changes whether an existing digest is published; admins do that.
 */
export async function buildWeeklyDigest(opts: { weekStart?: string; autoPublish?: boolean } = {}): Promise<DigestResult> {
  const db = getDb();
  const weekStart = opts.weekStart ? mondayOf(opts.weekStart) : previousWeek().weekStart;
  const weekEnd = addDays(weekStart, 6);
  const notes: string[] = [];

  const result = await db.transaction(async (tx) => {
    // Serialise concurrent builds of the same week.
    await tx.execute(sqlLock(`ca-digest:${weekStart}`));

    const items = await tx
      .select({ id: s.caItems.id })
      .from(s.caItems)
      .where(and(eq(s.caItems.status, "published"), gte(s.caItems.eventDate, weekStart), lte(s.caItems.eventDate, weekEnd)));
    const itemIds = items.map((i) => i.id);

    const [existing] = await tx.select().from(s.caWeeklyDigests).where(eq(s.caWeeklyDigests.weekStart, weekStart));
    const created = !existing;
    const isPublished = existing
      ? existing.isPublished
      : Boolean(opts.autoPublish) && itemIds.length >= AUTO_PUBLISH_MIN_ITEMS;
    if (created && opts.autoPublish && !isPublished) {
      notes.push(`Left as a draft: ${itemIds.length} published items (needs ${AUTO_PUBLISH_MIN_ITEMS}).`);
    }

    const [digest] = existing
      ? await tx
          .update(s.caWeeklyDigests)
          .set({ itemCount: itemIds.length, title: digestTitle(weekStart, weekEnd) })
          .where(eq(s.caWeeklyDigests.id, existing.id))
          .returning()
      : await tx
          .insert(s.caWeeklyDigests)
          .values({
            weekStart,
            weekEnd,
            slug: weekStart,
            title: digestTitle(weekStart, weekEnd),
            itemCount: itemIds.length,
            isPublished,
          })
          .returning();

    // Weekly quizzes were retired with the mock-test area: a digest is the week's news on one page.

    return {
      digestId: digest.id,
      slug: digest.slug,
      weekStart,
      weekEnd,
      created,
      isPublished: digest.isPublished,
      itemCount: itemIds.length,
      questionCount: 0,
      testId: null,
      notes,
    } satisfies DigestResult;
  });

  revalidateTag(CA_TAG);
  revalidateTag(CONTENT_TAG);
  return result;
}

/** Publish or unpublish a digest. */
export async function setDigestPublished(digestId: string, publish: boolean) {
  const db = getDb();
  const [digest] = await db
    .update(s.caWeeklyDigests)
    .set({ isPublished: publish })
    .where(eq(s.caWeeklyDigests.id, digestId))
    .returning();
  if (!digest) return null;
  revalidateTag(CA_TAG);
  revalidateTag(CONTENT_TAG);
  return digest;
}

const sqlLock = (key: string) => sql`select pg_advisory_xact_lock(hashtext(${key}))`;
