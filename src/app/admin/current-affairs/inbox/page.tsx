import Link from "next/link";
import { and, count, desc, eq, isNull, notExists } from "drizzle-orm";
import { z } from "zod";
import { CaInbox, type InboxItem } from "@/components/admin/current-affairs/ca-inbox";
import { getDb, schema as s } from "@/db";
import { todayIST } from "@/lib/ca/constants";

export const metadata = { title: "Current affairs inbox" };

const PAGE_SIZE = 50;

export default async function CaInboxPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const { page: rawPage } = await searchParams;
  const page = z.coerce.number().int().min(1).max(10_000).catch(1).parse(rawPage ?? 1);
  const db = getDb();
  // Waiting: not processed, and no story written for it yet.
  const waiting = and(
    isNull(s.caRawItems.processedAt),
    notExists(db.select({ id: s.caItems.id }).from(s.caItems).where(eq(s.caItems.rawItemId, s.caRawItems.id))),
  );
  const [[{ n: total }], rows] = await Promise.all([
    db.select({ n: count() }).from(s.caRawItems).where(waiting),
    db
      .select({
        id: s.caRawItems.id,
        title: s.caRawItems.title,
        link: s.caRawItems.link,
        publishedAt: s.caRawItems.publishedAt,
        fetchedAt: s.caRawItems.fetchedAt,
        rawSummary: s.caRawItems.rawSummary,
        lastError: s.caRawItems.lastError,
        source: s.caSources.name,
      })
      .from(s.caRawItems)
      .innerJoin(s.caSources, eq(s.caSources.id, s.caRawItems.sourceId))
      .where(waiting)
      .orderBy(desc(s.caRawItems.publishedAt), desc(s.caRawItems.fetchedAt))
      .limit(PAGE_SIZE)
      .offset((page - 1) * PAGE_SIZE),
  ]);
  const items: InboxItem[] = rows.map((r) => ({
    id: r.id,
    title: r.title,
    link: r.link,
    date: todayIST(r.publishedAt ?? r.fetchedAt),
    summary: r.rawSummary,
    source: r.source,
    lastError: r.lastError,
  }));
  const pages = Math.max(1, Math.ceil(Number(total) / PAGE_SIZE));

  return (
    <>
      <p className="mb-4 max-w-3xl text-sm text-muted-foreground">
        New entries from your feeds, fetched every morning. Write a story for the ones worth an aspirant&apos;s time and
        dismiss the rest. Only the stories you publish appear on the site.
      </p>
      <CaInbox items={items} total={Number(total)} />
      {pages > 1 && (
        <nav aria-label="Pagination" className="mt-4 flex items-center justify-between text-sm">
          {page > 1 ? (
            <Link className="font-medium text-primary hover:underline" href={`/admin/current-affairs/inbox?page=${page - 1}`}>
              ← Newer
            </Link>
          ) : (
            <span />
          )}
          <span className="text-muted-foreground">
            Page {page} of {pages}
          </span>
          {page < pages ? (
            <Link className="font-medium text-primary hover:underline" href={`/admin/current-affairs/inbox?page=${page + 1}`}>
              Older →
            </Link>
          ) : (
            <span />
          )}
        </nav>
      )}
    </>
  );
}
