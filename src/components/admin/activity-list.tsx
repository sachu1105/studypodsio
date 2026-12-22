import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { CATEGORY_LABEL, CATEGORY_VARIANT, dateTimeFmt, dayKey, dayLabel, deviceLabel, timeFmt } from "@/lib/admin/format";
import type { ActivityRow } from "@/lib/admin/users";

/** Where a target can be opened in the admin, when it has a page. */
function targetHref(type: string | null, id: string | null) {
  if (!type || !id) return null;
  switch (type) {
    case "user":
      return `/admin/users/${id}`;
    case "topic":
      return `/admin/topics/${id}`;
    case "exam":
      return `/admin/exams/${id}`;
    case "question":
      return `/admin/questions/${id}`;
    case "pyq_paper":
      return `/admin/pyq/${id}`;
    case "writing_guide":
      return `/admin/descriptive/guides/${id}`;
    case "descriptive_question":
      return `/admin/descriptive/questions/${id}`;
    default:
      return null;
  }
}

function Who({ row, showActor }: { row: ActivityRow; showActor: boolean }) {
  if (!showActor) return null;
  if (row.actorId) {
    return (
      <Link href={`/admin/users/${row.actorId}`} className="font-medium text-foreground hover:text-primary">
        {row.actorEmail ?? "Deleted user"}
      </Link>
    );
  }
  if (row.actorEmail) return <span className="font-medium text-foreground">{row.actorEmail}</span>;
  return <span>{row.category === "system" || row.category === "payment" ? "System" : "Anonymous"}</span>;
}

/** The audit log, grouped by day (IST). `showActor` is off on a user's own page, where it's always them. */
export function ActivityList({ rows, showActor = true, empty = "Nothing logged yet." }: { rows: ActivityRow[]; showActor?: boolean; empty?: string }) {
  if (rows.length === 0) {
    return <div className="rounded-xl border border-dashed p-10 text-center text-muted-foreground">{empty}</div>;
  }

  const groups: { key: string; label: string; rows: ActivityRow[] }[] = [];
  for (const r of rows) {
    const key = dayKey(r.createdAt);
    const last = groups.at(-1);
    if (last?.key === key) last.rows.push(r);
    else groups.push({ key, label: dayLabel(r.createdAt), rows: [r] });
  }

  return (
    <div className="space-y-5">
      {groups.map((g) => (
        <section key={g.key} aria-label={g.label}>
          <h3 className="mb-2 text-xs font-semibold tracking-[0.08em] text-muted-foreground uppercase">{g.label}</h3>
          <ol className="divide-y rounded-xl border bg-card">
            {g.rows.map((r) => {
              const href = targetHref(r.targetType, r.targetId);
              const meta = r.metadata && Object.keys(r.metadata).length ? JSON.stringify(r.metadata, null, 2) : null;
              return (
                <li key={r.id} className="grid grid-cols-[4.75rem_minmax(0,1fr)] gap-x-3 px-3 py-2.5 text-sm sm:grid-cols-[5.5rem_minmax(0,1fr)] sm:px-4">
                  <time dateTime={r.createdAt.toISOString()} title={dateTimeFmt.format(r.createdAt)} className="pt-0.5 text-xs text-muted-foreground tabular-nums">
                    {timeFmt.format(r.createdAt)}
                  </time>
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <Badge variant={CATEGORY_VARIANT[r.category]}>{CATEGORY_LABEL[r.category]}</Badge>
                      {!r.ok && <Badge variant="danger">Failed</Badge>}
                      <span className="min-w-0 break-words">{r.summary || r.action}</span>
                    </p>
                    <p className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                      <Who row={r} showActor={showActor} />
                      {showActor && r.actorRole === "admin" && <span>(admin)</span>}
                      {r.ip && <span>· {r.ip}</span>}
                      {r.userAgent && <span>· {deviceLabel(r.userAgent)}</span>}
                    </p>
                    <details className="group mt-1 text-xs">
                      <summary className="w-fit cursor-pointer text-muted-foreground hover:text-foreground">Details</summary>
                      <dl className="mt-2 grid grid-cols-[6rem_minmax(0,1fr)] gap-x-3 gap-y-1 rounded-lg bg-subtle p-3">
                        <dt className="text-muted-foreground">Action</dt>
                        <dd className="font-mono break-all">{r.action}</dd>
                        <dt className="text-muted-foreground">When</dt>
                        <dd>{dateTimeFmt.format(r.createdAt)} IST</dd>
                        {r.targetType && (
                          <>
                            <dt className="text-muted-foreground">Target</dt>
                            <dd className="font-mono break-all">
                              {href ? (
                                <Link href={href} className="text-primary hover:underline">
                                  {r.targetType} {r.targetId}
                                </Link>
                              ) : (
                                <>
                                  {r.targetType} {r.targetId ?? ""}
                                </>
                              )}
                            </dd>
                          </>
                        )}
                        {r.actorId && (
                          <>
                            <dt className="text-muted-foreground">User id</dt>
                            <dd className="font-mono break-all">{r.actorId}</dd>
                          </>
                        )}
                        {r.userAgent && (
                          <>
                            <dt className="text-muted-foreground">Browser</dt>
                            <dd className="break-all">{r.userAgent}</dd>
                          </>
                        )}
                        {meta && (
                          <>
                            <dt className="text-muted-foreground">Data</dt>
                            <dd>
                              <pre className="max-h-64 overflow-auto font-mono text-[0.6875rem] leading-relaxed whitespace-pre-wrap break-all">{meta}</pre>
                            </dd>
                          </>
                        )}
                      </dl>
                    </details>
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      ))}
    </div>
  );
}
