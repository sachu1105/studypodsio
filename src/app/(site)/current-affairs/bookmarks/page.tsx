import type { Metadata } from "next";
import Link from "next/link";
import { and, desc, eq } from "drizzle-orm";
import { ChevronLeft } from "lucide-react";
import { BookmarksProvider } from "@/components/ca/bookmarks";
import { AiNote } from "@/components/legal/ai-note";
import { CaItemEntry } from "@/components/ca/ca-item";
import { getDb, schema as s } from "@/db";
import { requireUser } from "@/lib/auth";
import { lockStories } from "@/lib/ca/lock";
import { getLock } from "@/lib/paid";

export const metadata: Metadata = {
  title: "My bookmarks",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

export default async function CaBookmarksPage() {
  const user = await requireUser("/current-affairs/bookmarks");
  const saved = await getDb()
    .select({
      id: s.caItems.id,
      title: s.caItems.title,
      summaryMd: s.caItems.summaryMd,
      category: s.caItems.category,
      eventDate: s.caItems.eventDate,
      sourceName: s.caItems.sourceName,
      sourceUrl: s.caItems.sourceUrl,
    })
    .from(s.caBookmarks)
    .innerJoin(s.caItems, eq(s.caItems.id, s.caBookmarks.caItemId))
    .where(and(eq(s.caBookmarks.userId, user.id), eq(s.caItems.status, "published")))
    .orderBy(desc(s.caBookmarks.createdAt));
  const items = lockStories(saved, await getLock("current_affairs"));

  return (
    <BookmarksProvider>
      <div className="container-article py-8 sm:py-12">
        <Link href="/current-affairs" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ChevronLeft className="size-4" aria-hidden="true" /> Current affairs
        </Link>
        <h1 className="mt-3 text-3xl font-medium sm:text-4xl">My bookmarks</h1>
        <p className="mt-2 text-lg text-muted-foreground">Stories you saved to revise later.</p>
        {items.length > 0 && <AiNote about="news" className="mt-3" />}

        <div className="mt-8 max-w-3xl">
          {items.length === 0 ? (
            <div className="rounded-xl border border-dashed p-10 text-center text-muted-foreground">
              Nothing saved yet. Tap <span className="font-medium text-foreground">Save</span> on any story to keep it here.{" "}
              <Link href="/current-affairs" className="font-medium text-primary hover:underline">
                Browse current affairs
              </Link>
            </div>
          ) : (
            <div className="divide-y border-y">
              {items.map((item) => (
                <CaItemEntry key={item.id} item={item} headingLevel={2} />
              ))}
            </div>
          )}
        </div>
      </div>
    </BookmarksProvider>
  );
}
