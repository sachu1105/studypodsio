import "server-only";

import { and, asc, desc, eq, gte, ilike, inArray, lt, lte, or, sql, type SQL } from "drizzle-orm";
import { unstable_cache } from "next/cache";
import { getDb, isDbConfigured, schema as s } from "@/db";
import { addDays, CA_CATEGORIES, CA_TAG, todayIST, type CaCategoryKey } from "@/lib/ca/constants";

/** What the public pages show for one item. Never includes the feed's own text. */
export type CaPublicItem = {
  id: string;
  title: string;
  summaryMd: string;
  category: CaCategoryKey;
  eventDate: string;
  sourceName: string;
  sourceUrl: string | null;
  /** Paid, and this reader hasn't bought it: the bundle to buy. The text was left out (src/lib/ca/lock.ts). */
  unlock?: string;
};

const publicColumns = {
  id: s.caItems.id,
  title: s.caItems.title,
  summaryMd: s.caItems.summaryMd,
  category: s.caItems.category,
  eventDate: s.caItems.eventDate,
  sourceName: s.caItems.sourceName,
  sourceUrl: s.caItems.sourceUrl,
};

const published = eq(s.caItems.status, "published");
const cacheOpts = { tags: [CA_TAG], revalidate: 3600 };

/** One edition: everything published on one day (IST). Items are in category order, then upload order. */
export type CaEdition = { date: string; items: CaPublicItem[]; publishedAt: string | null };
export type CaFeedPage = { days: CaEdition[]; nextBefore: string | null };

const FEED_DAYS = 7;

/**
 * The day an item went live, in IST: its edition. News is uploaded once a day, so a story about an event
 * two days ago still belongs to today's edition. Falls back to the event date for items without a publish time.
 */
const editionDate = sql<string>`to_char(coalesce(${s.caItems.publishedAt}, (${s.caItems.eventDate}::timestamp at time zone 'Asia/Kolkata')) at time zone 'Asia/Kolkata', 'YYYY-MM-DD')`;
const lastPublished = sql<string | null>`max(${s.caItems.publishedAt})`;

const categoryRank = new Map(CA_CATEGORIES.map((c, i) => [c, i]));

/**
 * The feed by edition, newest first, a few editions per page. `before` is the cursor: only editions before it.
 * Future-dated items (scheduled events) stay hidden until their day.
 */
async function loadFeed(opts: { category?: CaCategoryKey; q?: string; before?: string }): Promise<CaFeedPage> {
  if (!isDbConfigured) return { days: [], nextBefore: null };
  const db = getDb();
  const where: SQL[] = [published, lte(s.caItems.eventDate, todayIST())];
  if (opts.category) where.push(eq(s.caItems.category, opts.category));
  if (opts.before) where.push(sql`${editionDate} < ${opts.before}`);
  if (opts.q) {
    const term = `%${opts.q.replace(/[%_\\]/g, "\\$&")}%`;
    where.push(or(ilike(s.caItems.title, term), ilike(s.caItems.summaryMd, term))!);
  }
  const cond = and(...where);

  const editions = await db
    .select({ d: editionDate, at: lastPublished })
    .from(s.caItems)
    .where(cond)
    .groupBy(editionDate)
    .orderBy(desc(editionDate))
    .limit(FEED_DAYS + 1);
  if (!editions.length) return { days: [], nextBefore: null };

  const page = editions.slice(0, FEED_DAYS);
  const rows = await db
    .select({ ...publicColumns, edition: editionDate })
    .from(s.caItems)
    .where(and(cond, inArray(editionDate, page.map((e) => e.d))))
    .orderBy(asc(s.caItems.publishedAt), asc(s.caItems.createdAt), asc(s.caItems.title));

  const days = page.map(({ d, at }) => ({
    date: d,
    publishedAt: at ? new Date(at).toISOString() : null,
    items: rows
      .filter((r) => r.edition === d)
      .sort((a, b) => categoryRank.get(a.category)! - categoryRank.get(b.category)!)
      .map(({ edition: _edition, ...item }) => item),
  }));
  return { days, nextBefore: editions.length > FEED_DAYS ? page.at(-1)!.d : null };
}

const loadFeedCached = unstable_cache(
  (category: CaCategoryKey | undefined, before: string | undefined) => loadFeed({ category, before }),
  ["ca-feed-editions"],
  cacheOpts,
);

/** Categories that have at least one published story, for the filter chips. */
export const getCaCategoriesWithNews = unstable_cache(
  async (): Promise<CaCategoryKey[]> => {
    if (!isDbConfigured) return [];
    const rows = await getDb()
      .selectDistinct({ c: s.caItems.category })
      .from(s.caItems)
      .where(and(published, lte(s.caItems.eventDate, todayIST())));
    return rows.map((r) => r.c);
  },
  ["ca-categories"],
  cacheOpts,
);

export type CaEditionSummary = { date: string; count: number; publishedAt: string | null };

/** The latest editions (date, story count, last publish time), newest first. The first is the current one. */
export const getRecentEditions = unstable_cache(
  async (limit: number = 6): Promise<CaEditionSummary[]> => {
    if (!isDbConfigured) return [];
    const rows = await getDb()
      .select({ d: editionDate, n: sql<number>`count(*)`.mapWith(Number), at: lastPublished })
      .from(s.caItems)
      .where(and(published, lte(s.caItems.eventDate, todayIST())))
      .groupBy(editionDate)
      .orderBy(desc(editionDate))
      .limit(limit);
    return rows.map((r) => ({ date: r.d, count: r.n, publishedAt: r.at ? new Date(r.at).toISOString() : null }));
  },
  ["ca-editions"],
  cacheOpts,
);

export function getCaFeed(opts: { category?: CaCategoryKey; q?: string; before?: string }) {
  // Searches aren't cached: the key space is unbounded.
  return opts.q ? loadFeed(opts) : loadFeedCached(opts.category, opts.before);
}

export type CaEditionPage = CaEdition & {
  /** The nearest editions before and after, for "previous day" / "next day" links. */
  previous: string | null;
  next: string | null;
};

/** One day's edition on its own page (/current-affairs/2026-12-24). Null when nothing was published that day. */
export const getEditionByDate = unstable_cache(
  async (date: string): Promise<CaEditionPage | null> => {
    if (!isDbConfigured) return null;
    const db = getDb();
    const visible = and(published, lte(s.caItems.eventDate, todayIST()));
    const [rows, [prev], [next]] = await Promise.all([
      db
        .select({ ...publicColumns, at: s.caItems.publishedAt })
        .from(s.caItems)
        .where(and(visible, sql`${editionDate} = ${date}`))
        .orderBy(asc(s.caItems.publishedAt), asc(s.caItems.createdAt), asc(s.caItems.title)),
      db
        .select({ d: editionDate })
        .from(s.caItems)
        .where(and(visible, sql`${editionDate} < ${date}`))
        .orderBy(desc(editionDate))
        .limit(1),
      db
        .select({ d: editionDate })
        .from(s.caItems)
        .where(and(visible, sql`${editionDate} > ${date}`))
        .orderBy(asc(editionDate))
        .limit(1),
    ]);
    if (!rows.length) return null;
    const times = rows.flatMap((r) => (r.at ? [new Date(r.at).getTime()] : []));
    return {
      date,
      publishedAt: times.length ? new Date(Math.max(...times)).toISOString() : null,
      items: rows
        .sort((a, b) => categoryRank.get(a.category)! - categoryRank.get(b.category)!)
        .map(({ at: _at, ...item }) => item),
      previous: prev?.d ?? null,
      next: next?.d ?? null,
    };
  },
  ["ca-edition-page"],
  cacheOpts,
);

export type CaDigestPage = {
  id: string;
  slug: string;
  title: string;
  weekStart: string;
  weekEnd: string;
  items: CaPublicItem[];
  previous: string | null;
  next: string | null;
};

export const getDigestBySlug = unstable_cache(
  async (slug: string): Promise<CaDigestPage | null> => {
    if (!isDbConfigured) return null;
    const db = getDb();
    const [digest] = await db
      .select()
      .from(s.caWeeklyDigests)
      .where(and(eq(s.caWeeklyDigests.slug, slug), eq(s.caWeeklyDigests.isPublished, true)));
    if (!digest) return null;

    const [items, [prev], [next]] = await Promise.all([
      db
        .select(publicColumns)
        .from(s.caItems)
        .where(and(published, gte(s.caItems.eventDate, digest.weekStart), lte(s.caItems.eventDate, digest.weekEnd)))
        .orderBy(asc(s.caItems.category), desc(s.caItems.eventDate), asc(s.caItems.title)),
      db
        .select({ slug: s.caWeeklyDigests.slug })
        .from(s.caWeeklyDigests)
        .where(and(eq(s.caWeeklyDigests.isPublished, true), lt(s.caWeeklyDigests.weekStart, digest.weekStart)))
        .orderBy(desc(s.caWeeklyDigests.weekStart))
        .limit(1),
      db
        .select({ slug: s.caWeeklyDigests.slug })
        .from(s.caWeeklyDigests)
        .where(and(eq(s.caWeeklyDigests.isPublished, true), gte(s.caWeeklyDigests.weekStart, addDays(digest.weekStart, 1))))
        .orderBy(asc(s.caWeeklyDigests.weekStart))
        .limit(1),
    ]);

    return {
      id: digest.id,
      slug: digest.slug,
      title: digest.title,
      weekStart: digest.weekStart,
      weekEnd: digest.weekEnd,
      items,
      previous: prev?.slug ?? null,
      next: next?.slug ?? null,
    };
  },
  ["ca-digest"],
  cacheOpts,
);

export type CaDigestSummary = { slug: string; title: string; weekStart: string; weekEnd: string; itemCount: number; /** Stories on each day, Monday to Sunday. */ days: number[] };

export const getPublishedDigests = unstable_cache(
  async (limit: number = 12): Promise<CaDigestSummary[]> => {
    if (!isDbConfigured) return [];
    const db = getDb();
    const digests = await db
      .select({
        slug: s.caWeeklyDigests.slug,
        title: s.caWeeklyDigests.title,
        weekStart: s.caWeeklyDigests.weekStart,
        weekEnd: s.caWeeklyDigests.weekEnd,
      })
      .from(s.caWeeklyDigests)
      .where(eq(s.caWeeklyDigests.isPublished, true))
      .orderBy(desc(s.caWeeklyDigests.weekStart))
      .limit(limit);
    if (!digests.length) return [];
    // Counted now, not when the digest was built: stories can be added to a week later.
    const counts = await db
      .select({ day: s.caItems.eventDate, n: sql<number>`count(*)`.mapWith(Number) })
      .from(s.caItems)
      .where(and(published, gte(s.caItems.eventDate, digests.at(-1)!.weekStart), lte(s.caItems.eventDate, digests[0].weekEnd)))
      .groupBy(s.caItems.eventDate);
    const byDay = new Map(counts.map((c) => [c.day, c.n]));
    return digests.map((d) => {
      const days = Array.from({ length: 7 }, (_, i) => byDay.get(addDays(d.weekStart, i)) ?? 0);
      return { ...d, days, itemCount: days.reduce((a, b) => a + b, 0) };
    });
  },
  ["ca-digests-v2"],
  cacheOpts,
);

/**
 * Home page: three stories from the latest edition, whichever day that was, from different categories where it can
 * (Kerala and national first: the exam asks those most), plus the latest published digest.
 */
export const getCaHomeWidget = unstable_cache(
  async (): Promise<{ items: CaPublicItem[]; latestDigest: CaDigestSummary | null }> => {
    if (!isDbConfigured) return { items: [], latestDigest: null };
    const [rows, digests] = await Promise.all([
      getDb()
        .select({ ...publicColumns, edition: editionDate })
        .from(s.caItems)
        .where(and(published, lte(s.caItems.eventDate, todayIST())))
        .orderBy(desc(editionDate), desc(s.caItems.eventDate), desc(s.caItems.publishedAt))
        .limit(60),
      getPublishedDigests(1),
    ]);
    const rank = (c: CaCategoryKey) => (c === "kerala" ? -1 : categoryRank.get(c)!);
    const edition = rows.filter((r) => r.edition === rows[0].edition).sort((a, b) => rank(a.category) - rank(b.category));
    const firsts = edition.filter((r, i) => edition.findIndex((x) => x.category === r.category) === i);
    const items = [...firsts, ...edition.filter((r) => !firsts.includes(r))]
      .slice(0, 3)
      .map(({ edition: _edition, ...item }) => item);
    return { items, latestDigest: digests[0] ?? null };
  },
  ["ca-home-v4"],
  cacheOpts,
);

/** Quick revise: the last 7 days (or one category), oldest first so it reads like a recap. */
export const getReviseItems = unstable_cache(
  async (category: CaCategoryKey | undefined): Promise<CaPublicItem[]> => {
    if (!isDbConfigured) return [];
    const today = todayIST();
    const where: SQL[] = [published, gte(s.caItems.eventDate, addDays(today, -6)), lte(s.caItems.eventDate, today)];
    if (category) where.push(eq(s.caItems.category, category));
    return getDb()
      .select(publicColumns)
      .from(s.caItems)
      .where(and(...where))
      .orderBy(desc(s.caItems.eventDate), asc(s.caItems.title))
      .limit(100);
  },
  ["ca-revise"],
  cacheOpts,
);

/** For the sitemap: weekly digests, every daily edition (with its last publish time) and the latest publish time. */
export const getCaSitemapEntries = unstable_cache(
  async () => {
    if (!isDbConfigured) {
      return {
        digests: [] as { slug: string; updatedAt: Date }[],
        editions: [] as { date: string; updatedAt: string | null }[],
        latest: null as Date | null,
      };
    }
    const db = getDb();
    const [digests, editions, [latest]] = await Promise.all([
      db
        .select({ slug: s.caWeeklyDigests.slug, updatedAt: s.caWeeklyDigests.updatedAt })
        .from(s.caWeeklyDigests)
        .where(eq(s.caWeeklyDigests.isPublished, true)),
      db
        .select({ date: editionDate, at: lastPublished })
        .from(s.caItems)
        .where(and(published, lte(s.caItems.eventDate, todayIST())))
        .groupBy(editionDate)
        .orderBy(desc(editionDate)),
      db.select({ at: sql<Date | null>`max(${s.caItems.publishedAt})` }).from(s.caItems).where(published),
    ]);
    return {
      digests,
      editions: editions.map((e) => ({ date: e.date, updatedAt: e.at ? new Date(e.at).toISOString() : null })),
      latest: latest?.at ? new Date(latest.at) : null,
    };
  },
  // v2: carries editions; the new key keeps old cached entries from being read.
  ["ca-sitemap-v2"],
  cacheOpts,
);
