import Link from "next/link";
import { desc } from "drizzle-orm";
import { ExternalLink } from "lucide-react";
import { DownloadJson, YearUpload } from "@/components/admin/current-affairs/ca-year-upload";
import { InlineAction } from "@/components/admin/form";
import { Panel } from "@/components/admin/page-header";
import { Badge } from "@/components/ui/badge";
import { getDb, schema as s } from "@/db";
import { setYearPublished } from "@/lib/actions/admin/year-edition";
import { todayIST } from "@/lib/ca/constants";
import { storyCount, yearHref } from "@/lib/ca/years";
import { toYearFile, yearFileExample, yearPrompt } from "@/lib/ca/years/format";

export const metadata = { title: "Year-end edition" };

/** Upload and update /current-affairs/year/2026 and later years, without touching the code. */
export default async function CaYearPage() {
  const editions = await getDb().select().from(s.caYearEditions).orderBy(desc(s.caYearEditions.year));
  const year = Number(todayIST().slice(0, 4));

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <Panel
        title="Upload a year"
        description="Upload a year again to add stories or change them: a story with the same id is updated, the rest stay. A new year makes a new page."
      >
        <YearUpload prompt={yearPrompt(year)} example={yearFileExample(year)} exampleName={`year-${year}-example.json`} />
      </Panel>

      <Panel title="Editions" description="To fix or remove a story, download the file, edit it and upload it again." className="self-start">
        {editions.length === 0 ? (
          <p className="text-sm text-muted-foreground">No editions yet. Upload the first one.</p>
        ) : (
          <ul className="divide-y">
            {editions.map((e) => {
              const n = storyCount(e.content);
              return (
                <li key={e.year} className="space-y-2 py-4 first:pt-0 last:pb-0">
                  <p className="flex flex-wrap items-center gap-2 font-medium">
                    {e.year}
                    <Badge variant={e.isPublished ? "success" : "warning"}>{e.isPublished ? "Published" : "Hidden"}</Badge>
                    <span className="text-sm font-normal text-muted-foreground">
                      {n} {n === 1 ? "story" : "stories"} in {e.content.topics.length} {e.content.topics.length === 1 ? "topic" : "topics"}
                    </span>
                  </p>
                  <div className="flex flex-wrap items-center gap-1">
                    <DownloadJson name={`${e.year}.json`} value={toYearFile(e.year, e.content)} label="Download JSON" />
                    {e.isPublished && (
                      <Link href={yearHref(e.year)} className="inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-sm font-medium hover:bg-muted">
                        View <ExternalLink className="size-3.5" aria-hidden="true" />
                      </Link>
                    )}
                    <InlineAction
                      action={setYearPublished}
                      fields={{ year: String(e.year), publish: String(!e.isPublished) }}
                      variant={e.isPublished ? "ghost" : "soft"}
                    >
                      {e.isPublished ? "Unpublish" : "Publish"}
                    </InlineAction>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
    </div>
  );
}
