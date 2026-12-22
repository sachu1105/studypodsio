import { asc, count, desc, sql } from "drizzle-orm";
import { CaSourceForm, EditSource, RunIngestButton } from "@/components/admin/current-affairs/ca-source-form";
import { InlineAction } from "@/components/admin/form";
import { Panel } from "@/components/admin/page-header";
import { Badge } from "@/components/ui/badge";
import { getDb, schema as s } from "@/db";
import { toggleCaSource } from "@/lib/actions/admin/current-affairs";
import { isAiEnabled } from "@/lib/ai";
import { isLlmConfigured } from "@/lib/ca/llm";

export const metadata = { title: "Current affairs sources" };

const when = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });

export default async function CaSourcesPage() {
  const db = getDb();
  const [sources, rawCounts, runs] = await Promise.all([
    db.select().from(s.caSources).orderBy(desc(s.caSources.isActive), asc(s.caSources.name)),
    db
      .select({
        sourceId: s.caRawItems.sourceId,
        total: count(),
        pending: sql<number>`count(*) filter (where ${s.caRawItems.processedAt} is null)`.mapWith(Number),
      })
      .from(s.caRawItems)
      .groupBy(s.caRawItems.sourceId),
    db.select().from(s.caJobRuns).orderBy(desc(s.caJobRuns.startedAt)).limit(10),
  ]);
  const countsBy = new Map(rawCounts.map((r) => [r.sourceId, r]));
  const ai = isAiEnabled();
  const llm = isLlmConfigured();

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div className="space-y-6">
        <Panel
          title="Sources"
          description={
            ai
              ? "Feeds are checked every morning. Items are summarised by the AI and wait for review."
              : "Feeds are checked every morning. New items wait in the Inbox for you to write up."
          }
          actions={<RunIngestButton />}
        >
          {ai && !llm && (
            <p className="mb-4 rounded-lg bg-warning-soft p-3 text-sm text-warning-soft-foreground">
              AI is switched on but has no key, so new items are fetched but not summarised. Add{" "}
              <code>ANTHROPIC_API_KEY</code>, or set <code>AI_ENABLED=false</code> to work from the Inbox.
            </p>
          )}
          <ul className="divide-y">
            {sources.map((src) => {
              const c = countsBy.get(src.id);
              return (
                <li key={src.id} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-1.5 font-medium">
                        <span>{src.name}</span>
                        <Badge variant={src.type === "rss" ? "primary" : "neutral"}>{src.type === "rss" ? "RSS" : "Manual"}</Badge>
                        {src.isGovernment && <Badge variant="outline">Government</Badge>}
                        {!src.isActive && <Badge>Off</Badge>}
                      </p>
                      {src.url && <p className="mt-0.5 truncate text-sm text-muted-foreground">{src.url}</p>}
                      <p className="mt-0.5 text-sm text-muted-foreground">{src.attributionText}</p>
                      {src.type === "rss" && (
                        <p className="mt-1 text-xs text-muted-foreground">
                          {src.lastFetchedAt ? `Last checked ${when.format(src.lastFetchedAt)}` : "Not checked yet"}
                          {c ? ` · ${c.total} items fetched, ${c.pending} waiting for the AI` : ""}
                        </p>
                      )}
                      {src.lastError && (
                        <p className="mt-1 text-xs text-danger-soft-foreground" role="status">
                          Last check failed: {src.lastError}
                        </p>
                      )}
                    </div>
                  </div>
                  <EditSource
                    source={{
                      id: src.id,
                      name: src.name,
                      type: src.type,
                      url: src.url,
                      attributionText: src.attributionText,
                      isGovernment: src.isGovernment,
                    }}
                  >
                    <InlineAction
                      action={toggleCaSource}
                      fields={{ id: src.id, active: String(!src.isActive) }}
                      variant={src.isActive ? "ghost" : "soft"}
                    >
                      {src.isActive ? "Turn off" : "Turn on"}
                    </InlineAction>
                  </EditSource>
                </li>
              );
            })}
          </ul>
        </Panel>

        <Panel title="Recent runs" description="The last 10 daily and weekly jobs.">
          {runs.length === 0 ? (
            <p className="text-sm text-muted-foreground">No runs yet.</p>
          ) : (
            <ul className="divide-y text-sm">
              {runs.map((r) => {
                const st = r.stats as Record<string, unknown>;
                const summary =
                  r.job === "daily"
                    ? `${st.newItems ?? 0} new, ${st.drafts ?? 0} drafts, ${st.skipped ?? 0} skipped${st.llm === "not_configured" ? ", AI has no key" : ""}`
                    : `${st.itemCount ?? 0} items${st.isPublished ? ", published" : ""}`;
                return (
                  <li key={r.id} className="py-2.5 first:pt-0 last:pb-0">
                    <p className="flex flex-wrap items-center gap-2">
                      <span className="font-medium capitalize">{r.job}</span>
                      <Badge variant={r.ok === null ? "neutral" : r.ok ? "success" : "danger"}>
                        {r.ok === null ? "Running" : r.ok ? "OK" : "Problems"}
                      </Badge>
                      <span className="text-muted-foreground">{when.format(r.startedAt)}</span>
                    </p>
                    {r.ok !== null && <p className="text-muted-foreground">{summary}</p>}
                    {r.errors.length > 0 && (
                      <ul className="mt-1 list-disc pl-5 text-xs text-danger-soft-foreground">
                        {r.errors.slice(0, 3).map((e, i) => (
                          <li key={i}>{e}</li>
                        ))}
                        {r.errors.length > 3 && <li>…and {r.errors.length - 3} more</li>}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
      </div>

      <Panel title="Add a source" className="self-start">
        <CaSourceForm source={{ name: "", type: "rss", url: null, attributionText: "", isGovernment: false }} />
      </Panel>
    </div>
  );
}
