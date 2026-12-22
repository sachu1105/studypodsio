import Link from "next/link";
import { Download, X } from "lucide-react";
import { ActivityList } from "@/components/admin/activity-list";
import { PageHeader } from "@/components/admin/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AUDIT_CATEGORIES } from "@/db/schema";
import { CATEGORY_LABEL } from "@/lib/admin/format";
import { ACTIVITY_PAGE_SIZE, activityCounts24h, activityFilterSchema, emailOf, listActivity, type ActivityFilter } from "@/lib/admin/users";
import { cn } from "@/lib/utils";

export const metadata = { title: "Activity log" };

export default async function AdminActivityPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const f = activityFilterSchema.parse(await searchParams);
  const [{ rows, total, page }, counts, userEmail] = await Promise.all([
    listActivity(f),
    activityCounts24h(),
    f.user ? emailOf(f.user) : Promise.resolve(null),
  ]);
  const pages = Math.max(1, Math.ceil(total / ACTIVITY_PAGE_SIZE));
  const count24 = Object.fromEntries(counts.map((c) => [c.category, c]));
  const failed24 = counts.reduce((a, c) => a + c.failed, 0);

  const params = (overrides: Partial<Record<keyof ActivityFilter, string | number | undefined>>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...f, ...overrides })) if (v !== undefined && v !== "") p.set(k, String(v));
    return p.toString();
  };
  const qs = (o: Partial<Record<keyof ActivityFilter, string | number | undefined>>) => {
    const str = params(o);
    return str ? `/admin/activity?${str}` : "/admin/activity";
  };

  return (
    <>
      <PageHeader
        title="Activity log"
        description="Every sign-in, student action, admin change, payment and scheduled job, newest first. Times are IST. Entries can't be edited."
        actions={
          <Button asChild variant="outline" size="sm">
            <a href={`/admin/activity/export?${params({ page: undefined })}`} download>
              <Download /> Export CSV
            </a>
          </Button>
        }
      />

      <nav aria-label="Filter by kind" className="mb-3 flex flex-wrap gap-1">
        {[undefined, ...AUDIT_CATEGORIES].map((c) => {
          const n = c ? (count24[c]?.n ?? 0) : counts.reduce((a, x) => a + x.n, 0);
          return (
            <Link
              key={c ?? "all"}
              href={qs({ category: c, page: undefined })}
              aria-current={f.category === c ? "page" : undefined}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium",
                f.category === c ? "bg-card shadow-sm ring-1 ring-border" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {c ? CATEGORY_LABEL[c] : "All"}
              <span className="text-xs font-normal text-muted-foreground tabular-nums" title="In the last 24 hours">
                {n}
              </span>
            </Link>
          );
        })}
        <Link
          href={qs({ outcome: f.outcome ? undefined : "failed", page: undefined })}
          aria-current={f.outcome ? "page" : undefined}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium",
            f.outcome ? "bg-danger-soft text-danger-soft-foreground" : "text-muted-foreground hover:text-foreground",
          )}
        >
          Failures only
          <span className="text-xs font-normal tabular-nums" title="In the last 24 hours">{failed24}</span>
        </Link>
      </nav>
      <p className="mb-3 text-xs text-muted-foreground">Numbers next to each filter count the last 24 hours.</p>

      <form method="get" className="mb-4 grid grid-cols-[minmax(0,1fr)] gap-3 rounded-xl border bg-card p-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,2fr)_10rem_10rem_auto] lg:items-end [&>*]:min-w-0">
        {f.category && <input type="hidden" name="category" value={f.category} />}
        {f.outcome && <input type="hidden" name="outcome" value={f.outcome} />}
        {f.user && <input type="hidden" name="user" value={f.user} />}
        <div className="grid gap-1">
          <Label htmlFor="q" className="text-xs text-muted-foreground">Search</Label>
          <Input id="q" name="q" placeholder="Email, action, IP or text…" defaultValue={f.q} className="h-10" />
        </div>
        <div className="grid gap-1">
          <Label htmlFor="from" className="text-xs text-muted-foreground">From</Label>
          <Input id="from" name="from" type="date" defaultValue={f.from} className="h-10" />
        </div>
        <div className="grid gap-1">
          <Label htmlFor="to" className="text-xs text-muted-foreground">To</Label>
          <Input id="to" name="to" type="date" defaultValue={f.to} className="h-10" />
        </div>
        <div className="flex gap-2">
          <Button type="submit" size="sm" className="h-10">Filter</Button>
          <Button asChild variant="ghost" size="sm" className="h-10">
            <Link href="/admin/activity">Reset</Link>
          </Button>
        </div>
      </form>

      <div className="mb-3 flex flex-wrap items-center gap-2 text-sm text-muted-foreground" aria-live="polite">
        <span>
          {total.toLocaleString("en-IN")} {total === 1 ? "entry" : "entries"}
        </span>
        {f.user && (
          <Link
            href={qs({ user: undefined, page: undefined })}
            className="inline-flex items-center gap-1 rounded-full bg-primary-soft px-2.5 py-0.5 text-xs font-medium text-primary-soft-foreground hover:opacity-90"
          >
            Only {userEmail}
            <X className="size-3" aria-hidden="true" />
            <span className="sr-only">(show everyone)</span>
          </Link>
        )}
      </div>

      <ActivityList rows={rows} empty="Nothing matches these filters." />

      {pages > 1 && (
        <nav aria-label="Pagination" className="mt-4 flex items-center justify-between text-sm">
          {page > 1 ? <Link className="font-medium text-primary hover:underline" href={qs({ page: page - 1 })}>← Newer</Link> : <span />}
          <span className="text-muted-foreground">Page {page} of {pages}</span>
          {page < pages ? <Link className="font-medium text-primary hover:underline" href={qs({ page: page + 1 })}>Older →</Link> : <span />}
        </nav>
      )}
    </>
  );
}
