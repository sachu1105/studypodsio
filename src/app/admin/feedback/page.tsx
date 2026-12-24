import Link from "next/link";
import { avg, count, desc, isNotNull, isNull } from "drizzle-orm";
import { Mail, MailOpen, Reply, Trash2 } from "lucide-react";
import { z } from "zod";
import { InlineAction } from "@/components/admin/form";
import { PageHeader } from "@/components/admin/page-header";
import { Stars } from "@/components/feedback/stars";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getDb, schema as s } from "@/db";
import { deleteFeedback, setFeedbackRead } from "@/lib/actions/admin/feedback";
import { requireAdmin } from "@/lib/auth";
import { FEEDBACK_KINDS } from "@/lib/feedback";
import { cn } from "@/lib/utils";

export const metadata = { title: "Letters" };

const PAGE_SIZE = 50;
const FILTERS = { new: "New", read: "Read", all: "All" } as const;
type Filter = keyof typeof FILTERS;
const KIND_BADGE = { suggestion: "primary", help: "warning", love: "danger" } as const;
const dateFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

const href = (show: Filter, page = 1) => {
  const q = new URLSearchParams({ ...(show !== "new" && { show }), ...(page > 1 && { page: String(page) }) }).toString();
  return `/admin/feedback${q ? `?${q}` : ""}`;
};

export default async function FeedbackInboxPage({ searchParams }: { searchParams: Promise<{ show?: string; page?: string }> }) {
  await requireAdmin();
  const params = await searchParams;
  const show = z.enum(["new", "read", "all"]).catch("new").parse(params.show);
  const page = z.coerce.number().int().min(1).max(10_000).catch(1).parse(params.page);
  const db = getDb();
  const where = show === "new" ? isNull(s.feedback.readAt) : show === "read" ? isNotNull(s.feedback.readAt) : undefined;

  const [rows, [totals], ratings] = await Promise.all([
    db
      .select()
      .from(s.feedback)
      .where(where)
      .orderBy(desc(s.feedback.createdAt), desc(s.feedback.id))
      .limit(PAGE_SIZE)
      .offset((page - 1) * PAGE_SIZE),
    db.select({ all: count(), read: count(s.feedback.readAt), rated: count(s.feedback.rating), average: avg(s.feedback.rating) }).from(s.feedback),
    db.select({ rating: s.feedback.rating, n: count() }).from(s.feedback).where(isNotNull(s.feedback.rating)).groupBy(s.feedback.rating),
  ]);
  const counts: Record<Filter, number> = { new: totals.all - totals.read, read: totals.read, all: totals.all };
  const pages = Math.max(1, Math.ceil(counts[show] / PAGE_SIZE));

  return (
    <>
      <PageHeader title="Letters" description="Suggestions, help requests and ratings from the Write to us page." />

      {totals.rated > 0 && (
        <section aria-label="Ratings" className="mb-6 flex flex-col gap-5 rounded-xl border bg-card p-5 sm:flex-row sm:items-center sm:gap-10">
          <div>
            <p className="text-4xl font-semibold tabular-nums">{Number(totals.average).toFixed(1)}</p>
            <Stars rating={Math.round(Number(totals.average))} className="mt-1" />
            <p className="mt-1 text-sm text-muted-foreground">
              {totals.rated} {totals.rated === 1 ? "rating" : "ratings"}
            </p>
          </div>
          <ul className="max-w-sm flex-1 space-y-1.5 text-sm">
            {[5, 4, 3, 2, 1].map((r) => {
              const n = ratings.find((x) => x.rating === r)?.n ?? 0;
              return (
                <li key={r} className="flex items-center gap-3 tabular-nums">
                  <span className="w-12 shrink-0 text-muted-foreground">
                    {r} {r === 1 ? "star" : "stars"}
                  </span>
                  <span className="h-2 flex-1 overflow-hidden rounded-full bg-muted" aria-hidden="true">
                    <span className="block h-full rounded-full bg-review" style={{ width: `${(n / totals.rated) * 100}%` }} />
                  </span>
                  <span className="w-8 text-right">{n}</span>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <nav aria-label="Show" className="mb-4 flex gap-1">
        {(Object.keys(FILTERS) as Filter[]).map((f) => (
          <Link
            key={f}
            href={href(f)}
            aria-current={show === f ? "page" : undefined}
            className={cn(
              "inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-sm font-medium",
              show === f ? "bg-foreground text-background" : "text-muted-foreground hover:bg-muted",
            )}
          >
            {FILTERS[f]} <span className="tabular-nums">{counts[f]}</span>
          </Link>
        ))}
      </nav>

      {rows.length === 0 ? (
        <div className="rounded-xl border border-dashed p-10 text-center text-muted-foreground">
          {show === "new" ? "No new letters." : "No letters here yet."}
        </div>
      ) : (
        <ul className="grid grid-cols-[minmax(0,1fr)] gap-3 xl:grid-cols-2">
          {rows.map((f) => (
            <li key={f.id} className="flex flex-col rounded-xl border bg-card p-4 sm:p-5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={KIND_BADGE[f.kind]}>{FEEDBACK_KINDS[f.kind].label}</Badge>
                {f.rating && <Stars rating={f.rating} />}
                <span className="ml-auto text-sm text-muted-foreground">{dateFmt.format(f.createdAt)}</span>
              </div>
              {f.message ? (
                <p className="mt-3 break-words whitespace-pre-wrap">{f.message}</p>
              ) : (
                <p className="mt-3 text-muted-foreground">Only a rating, no message.</p>
              )}
              <p className="mt-3 text-sm break-words">
                <span className="font-medium">{f.name || "No name given"}</span>
                {f.email && <span className="text-muted-foreground"> · {f.email}</span>}
                {f.userId ? (
                  <>
                    {" · "}
                    <Link href={`/admin/users/${f.userId}`} className="text-primary hover:underline">
                      View student
                    </Link>
                  </>
                ) : (
                  <span className="text-muted-foreground"> · Not signed in</span>
                )}
              </p>
              <div className="mt-auto flex flex-wrap gap-1 pt-4">
                {f.email && (
                  <Button asChild size="sm" variant="soft">
                    <a href={`mailto:${encodeURIComponent(f.email)}?subject=${encodeURIComponent("Your letter to StudyPods")}`}>
                      <Reply /> Reply
                    </a>
                  </Button>
                )}
                <InlineAction action={setFeedbackRead} fields={{ id: f.id, read: f.readAt ? "no" : "yes" }}>
                  {f.readAt ? <Mail /> : <MailOpen />} {f.readAt ? "Mark unread" : "Mark read"}
                </InlineAction>
                <InlineAction action={deleteFeedback} fields={{ id: f.id }} confirm="Delete this letter? This can't be undone.">
                  <Trash2 /> Delete
                </InlineAction>
              </div>
            </li>
          ))}
        </ul>
      )}

      {pages > 1 && (
        <nav aria-label="Pages" className="mt-5 flex items-center justify-between gap-3 text-sm">
          {page > 1 ? <Link href={href(show, page - 1)} className="font-medium text-primary hover:underline">Newer</Link> : <span />}
          <span className="text-muted-foreground tabular-nums">
            Page {page} of {pages}
          </span>
          {page < pages ? <Link href={href(show, page + 1)} className="font-medium text-primary hover:underline">Older</Link> : <span />}
        </nav>
      )}
    </>
  );
}
