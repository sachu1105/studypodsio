import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import { ExternalLink } from "lucide-react";
import { z } from "zod";
import { CaItemForm } from "@/components/admin/current-affairs/ca-forms";
import { Panel } from "@/components/admin/page-header";
import { getDb, schema as s } from "@/db";
import { todayIST } from "@/lib/ca/constants";
import { siteConfig } from "@/lib/site";

export const metadata = { title: "Add current affairs" };

export default async function NewCurrentAffairsPage({ searchParams }: { searchParams: Promise<{ raw?: string }> }) {
  const { raw } = await searchParams;
  const db = getDb();
  const rawId = z.uuid().safeParse(raw).success ? raw! : null;
  const [sources, [rawItem]] = await Promise.all([
    db.select({ name: s.caSources.name }).from(s.caSources).orderBy(asc(s.caSources.name)),
    rawId
      ? db
          .select({
            id: s.caRawItems.id,
            title: s.caRawItems.title,
            link: s.caRawItems.link,
            publishedAt: s.caRawItems.publishedAt,
            rawSummary: s.caRawItems.rawSummary,
            processedAt: s.caRawItems.processedAt,
            sourceName: s.caSources.name,
          })
          .from(s.caRawItems)
          .innerJoin(s.caSources, eq(s.caSources.id, s.caRawItems.sourceId))
          .where(eq(s.caRawItems.id, rawId))
      : Promise.resolve([]),
  ]);

  return (
    <div className="grid max-w-6xl grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <Panel
        title={rawItem ? "Write story" : "Add an item"}
        description={
          rawItem
            ? "Title, link and date are filled in from the feed. Write the summary in your own words."
            : "For news the feeds miss, such as Kerala government announcements. Link the original so students can check it."
        }
      >
        {rawItem?.processedAt && (
          <p className="mb-4 rounded-lg bg-warning-soft p-3 text-sm text-warning-soft-foreground">
            This inbox item was already handled. Saving will be refused if a story exists for it.
          </p>
        )}
        <CaItemForm
          sources={sources.map((x) => x.name)}
          item={{
            title: rawItem?.title ?? "",
            summaryMd: "",
            category: "kerala",
            eventDate: rawItem?.publishedAt ? todayIST(rawItem.publishedAt) : todayIST(),
            examTags: [siteConfig.defaultExamSlug],
            sourceName: rawItem?.sourceName ?? "",
            sourceUrl: rawItem?.link ?? null,
            rawItemId: rawItem?.id,
          }}
        />
      </Panel>
      {rawItem && (
        <aside className="xl:sticky xl:top-6 xl:self-start">
          <Panel title="From the feed">
            <p className="font-medium">{rawItem.title}</p>
            {rawItem.rawSummary && (
              <p className="mt-2 text-sm whitespace-pre-line text-muted-foreground">{rawItem.rawSummary}</p>
            )}
            <p className="mt-3 text-sm text-muted-foreground">{rawItem.sourceName}</p>
            {rawItem.link && (
              <a
                href={rawItem.link}
                target="_blank"
                rel="noopener noreferrer nofollow"
                className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
              >
                Read the original <ExternalLink className="size-3.5" aria-hidden="true" />
                <span className="sr-only">(opens in a new tab)</span>
              </a>
            )}
            <p className="mt-4 text-xs text-muted-foreground">
              Summarise in your own words. Don&apos;t paste the article.{" "}
              <Link href="/admin/current-affairs/inbox" className="text-primary hover:underline">
                Back to the Inbox
              </Link>
            </p>
          </Panel>
        </aside>
      )}
    </div>
  );
}
