import Link from "next/link";
import { desc, getTableColumns, sql } from "drizzle-orm";
import { ExternalLink } from "lucide-react";
import { ActionForm, InlineAction, SubmitButton, TextField } from "@/components/admin/form";
import { Panel } from "@/components/admin/page-header";
import { Badge } from "@/components/ui/badge";
import { getDb, schema as s } from "@/db";
import { buildDigestNow, setDigestPublishedAction } from "@/lib/actions/admin/current-affairs";
import { formatWeekRange, previousWeek } from "@/lib/ca/constants";
import { AUTO_PUBLISH_MIN_ITEMS } from "@/lib/ca/digest";

export const metadata = { title: "Weekly digests" };

export default async function CaDigestsPage() {
  const digests = await getDb()
    .select({
      ...getTableColumns(s.caWeeklyDigests),
      // Counted now: stories can be added to a week after its digest is built.
      itemCount: sql<number>`(select count(*) from ${s.caItems} i where i.status = 'published' and i.event_date between "ca_weekly_digests"."week_start" and "ca_weekly_digests"."week_end")`.mapWith(Number),
    })
    .from(s.caWeeklyDigests)
    .orderBy(desc(s.caWeeklyDigests.weekStart))
    .limit(60);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <Panel
        title="Weekly digests"
        description={`Built every Monday at 6 AM from last week’s published items. Published automatically when there are at least ${AUTO_PUBLISH_MIN_ITEMS}.`}
      >
        {digests.length === 0 ? (
          <p className="text-sm text-muted-foreground">No digests yet.</p>
        ) : (
          <ul className="divide-y">
            {digests.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center gap-3 py-3 first:pt-0 last:pb-0">
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-1.5 font-medium">
                    {formatWeekRange(d.weekStart, d.weekEnd)}
                    <Badge variant={d.isPublished ? "success" : "warning"}>{d.isPublished ? "Published" : "Draft"}</Badge>
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {d.itemCount} items
                  </p>
                </div>
                <div className="flex flex-wrap gap-1">
                  {d.isPublished && (
                    <Link
                      href={`/current-affairs/week/${d.slug}`}
                      className="inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-sm font-medium hover:bg-muted"
                    >
                      View <ExternalLink className="size-3.5" aria-hidden="true" />
                    </Link>
                  )}
                  <InlineAction action={buildDigestNow} fields={{ week: d.weekStart }} title="Rebuild with the latest approved items">
                    Rebuild
                  </InlineAction>
                  <InlineAction
                    action={setDigestPublishedAction}
                    fields={{ id: d.id, publish: String(!d.isPublished) }}
                    variant={d.isPublished ? "ghost" : "soft"}
                  >
                    {d.isPublished ? "Unpublish" : "Publish"}
                  </InlineAction>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title="Build a week" description="Pick any day in the week. Rebuilding keeps the digest’s published state." className="self-start">
        <ActionForm action={buildDigestNow} className="space-y-4">
          <TextField name="week" label="A day in the week" type="date" defaultValue={previousWeek().weekStart} />
          <SubmitButton pendingText="Building…">Build digest</SubmitButton>
        </ActionForm>
      </Panel>
    </div>
  );
}
