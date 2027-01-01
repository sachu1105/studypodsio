import {
  CalendarClock,
  Cable,
  Database,
  ExternalLink,
  FolderOpen,
  Gauge,
  GitCommitHorizontal,
  Globe,
  HardDrive,
  KeyRound,
  Rocket,
  UserCheck,
  Users,
  Zap,
} from "lucide-react";
import { PageHeader, Panel } from "@/components/admin/page-header";
import {
  Breakdown,
  DeployState,
  LevelBadge,
  MeterCard,
  RowBar,
  StatTile,
  formatBytes,
  formatNumber,
  formatPercent,
  levelOf,
  timeAgo,
} from "@/components/admin/usage";
import { Button } from "@/components/ui/button";
import { getUsage, type TableUsage } from "@/lib/admin/usage";
import vercelConfig from "../../../../../vercel.json";

export const metadata = { title: "Usage" };

/** Friendly names for the programs holding database connections. */
function appName(raw: string) {
  if (raw === "postgres.js") return "This website";
  if (raw.startsWith("PostgREST")) return "Supabase API";
  if (raw === "supabase_auth_admin") return "Supabase Auth";
  if (raw === "supabase_storage_admin") return "Supabase Storage";
  if (/supavisor/i.test(raw)) return "Connection pooler";
  if (/realtime/i.test(raw)) return "Supabase Realtime";
  if (/pg_cron/i.test(raw)) return "Scheduled database jobs";
  if (/studio|pg-meta|postgres-meta/i.test(raw)) return "Supabase dashboard";
  return raw;
}

/** "0 0 * * *" → "Every day at 5:30 am IST". Handles the simple shapes this project uses; others show raw. */
function describeCron(expr: string) {
  const [min, hour, dom, mon, dow] = expr.trim().split(/\s+/);
  if (!/^\d+$/.test(min) || !/^\d+$/.test(hour) || dom !== "*" || mon !== "*") return expr;
  const total = (Number(hour) * 60 + Number(min) + 330) % 1440; // UTC → IST (+5:30)
  const shift = Number(hour) * 60 + Number(min) + 330 >= 1440 ? 1 : 0;
  const time = new Date(Date.UTC(2000, 0, 1, Math.floor(total / 60), total % 60)).toLocaleTimeString("en-IN", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "UTC",
  });
  const days = ["Sundays", "Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays"];
  if (dow === "*") return `Every day at ${time} IST`;
  if (/^\d$/.test(dow)) return `${days[(Number(dow) + shift) % 7]} at ${time} IST`;
  return expr;
}

function cronLabel(path: string) {
  const name = path.split("/").pop() ?? path;
  return name.replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase());
}

export default async function UsagePage() {
  const u = await getUsage();
  const db = u.database.ok ? u.database.data : null;
  const files = u.storage.ok ? u.storage.data : null;
  const users = u.auth.ok ? u.auth.data : null;
  const conns = u.connections.ok ? u.connections.data : null;

  const supabaseHome = u.projectRef ? `https://supabase.com/dashboard/project/${u.projectRef}` : "https://supabase.com/dashboard";
  const supabaseUsage = "https://supabase.com/dashboard/org/_/usage";
  const vercelUsage = "https://vercel.com/d?to=%2F%5Bteam%5D%2F%7E%2Fusage&title=Usage";
  const measured = u.measuredAt.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

  const appTables = db?.tables ?? [];
  const topTables = appTables.slice(0, 10);
  const restTables = appTables.slice(10);
  const biggest = appTables[0]?.bytes || 1;

  return (
    <>
      <PageHeader
        title="Usage"
        description={
          <>
            How much of your Supabase and Vercel plans the site is using, read live at {measured}. Reload the page
            to update.
          </>
        }
        actions={
          <>
            <Button asChild size="sm" variant="outline">
              <a href={supabaseHome} target="_blank" rel="noreferrer">
                Supabase <ExternalLink />
              </a>
            </Button>
            <Button asChild size="sm" variant="outline">
              <a href="https://vercel.com/dashboard" target="_blank" rel="noreferrer">
                Vercel <ExternalLink />
              </a>
            </Button>
          </>
        }
      />

      <div className="mb-3 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
        <span className="inline-flex items-center gap-1.5 rounded-full border bg-card px-3 py-1">
          <Gauge className="size-3.5" aria-hidden="true" />
          Limits shown for Supabase <strong className="font-medium text-foreground">{u.plan.label}</strong> plan
        </span>
        {db && (
          <span className="inline-flex items-center gap-1.5 rounded-full border bg-card px-3 py-1">
            <Database className="size-3.5" aria-hidden="true" />
            Postgres {db.version} · restarted {timeAgo(new Date(db.startedAt))}
          </span>
        )}
      </div>

      {/* ── The three plan limits ─────────────────────────────────────────── */}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-3">
        <MeterCard
          icon={Database}
          title="Database"
          used={db?.bytes ?? null}
          limit={u.plan.dbBytes}
          format={(n) => formatBytes(n)}
          footnote={
            db ? (
              <>
                {formatNumber(appTables.length)} tables · {formatNumber(appTables.reduce((a, t) => a + t.rows, 0))} rows
              </>
            ) : undefined
          }
        />
        <MeterCard
          icon={HardDrive}
          title="File storage"
          used={files?.bytes ?? null}
          limit={u.plan.storageBytes}
          format={(n) => formatBytes(n)}
          footnote={
            files ? (
              <>
                {formatNumber(files.files)} file{files.files === 1 ? "" : "s"} in {files.buckets.length} bucket
                {files.buckets.length === 1 ? "" : "s"}
              </>
            ) : undefined
          }
        />
        <MeterCard
          icon={UserCheck}
          title="Monthly active users"
          used={users?.active30d ?? null}
          limit={u.plan.mau}
          format={formatNumber}
          footnote={users ? <>People who signed in during the last 30 days</> : undefined}
        />
      </div>

      {/* ── Quick numbers ─────────────────────────────────────────────────── */}
      <dl className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile
          icon={Users}
          label="Signed-up users"
          value={users ? formatNumber(users.total) : "–"}
          sub={users ? `+${formatNumber(users.new7d)} in the last 7 days` : undefined}
        />
        <StatTile
          icon={KeyRound}
          label="Signed in today"
          value={users ? formatNumber(users.signedInToday) : "–"}
          sub="In the last 24 hours"
        />
        <StatTile
          icon={Cable}
          label="Database connections"
          value={conns ? formatNumber(conns.open) : "–"}
          sub={conns ? `of ${conns.max} allowed · ${conns.active} busy now` : undefined}
        />
        <StatTile
          icon={Zap}
          label="Cache hit rate"
          value={db?.cacheHitRatio != null ? formatPercent(db.cacheHitRatio) : "–"}
          sub={
            db?.cacheHitRatio != null ? (
              db.cacheHitRatio >= 0.99 ? (
                "Reads mostly served from memory"
              ) : (
                "Aim for 99%; it rises as the site warms up"
              )
            ) : undefined
          }
        />
      </dl>

      {/* ── Where the space goes ──────────────────────────────────────────── */}
      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[1.5fr_1fr]">
        <Panel title="What's using the database" description="Every table, with its indexes, by size.">
          {db ? (
            <>
              <Breakdown
                label="Database size by area"
                parts={[
                  { name: "Your content", hint: "Questions, topics, papers, attempts…", bytes: db.groups.app },
                  { name: "Sign-in & sessions", hint: "Supabase Auth: users, sessions, logs", bytes: db.groups.auth },
                  { name: "File records", hint: "Supabase Storage: file listings", bytes: db.groups.storage },
                  { name: "Postgres itself", hint: "System catalogs, extensions, free space", bytes: db.groups.other },
                ]}
              />
              <h3 className="mt-7 mb-2 text-sm font-medium">Largest tables</h3>
              <TableList tables={topTables} biggest={biggest} />
              {restTables.length > 0 && (
                <details className="group mt-1">
                  <summary className="cursor-pointer list-none py-2 text-sm font-medium text-primary hover:underline [&::-webkit-details-marker]:hidden">
                    <span className="group-open:hidden">Show {restTables.length} more tables</span>
                    <span className="hidden group-open:inline">Show fewer</span>
                  </summary>
                  <TableList tables={restTables} biggest={biggest} />
                </details>
              )}
            </>
          ) : (
            <Unavailable />
          )}
        </Panel>

        <div className="flex flex-col gap-6">
          <Panel title="File storage" description="Uploaded PDFs and other files.">
            {files ? (
              files.buckets.length === 0 ? (
                <Empty icon={FolderOpen} text="No storage buckets yet." />
              ) : (
                <>
                  <ul className="divide-y">
                    {files.buckets.map((b) => (
                      <li key={b.id} className="flex items-center gap-3 py-2.5 first:pt-0">
                        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-muted">
                          <FolderOpen className="size-4 text-muted-foreground" aria-hidden="true" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium">{b.id}</span>
                          <span className="block text-xs text-muted-foreground">
                            {formatNumber(b.files)} file{b.files === 1 ? "" : "s"} · {b.isPublic ? "Public" : "Private"}
                          </span>
                        </span>
                        <span className="text-sm tabular-nums">{formatBytes(b.bytes)}</span>
                      </li>
                    ))}
                  </ul>
                  {files.largest.length > 0 ? (
                    <>
                      <h3 className="mt-5 mb-2 text-sm font-medium">Largest files</h3>
                      <ul className="space-y-2">
                        {files.largest.map((f) => (
                          <li key={`${f.bucket}/${f.name}`} className="flex items-baseline gap-3 text-sm">
                            <span className="min-w-0 flex-1 truncate" title={`${f.bucket}/${f.name}`}>
                              {f.name.split("/").pop()}
                            </span>
                            <span className="shrink-0 text-xs text-muted-foreground">{timeAgo(new Date(f.createdAt))}</span>
                            <span className="w-16 shrink-0 text-right tabular-nums">{formatBytes(f.bytes)}</span>
                          </li>
                        ))}
                      </ul>
                    </>
                  ) : (
                    <p className="mt-3 text-sm text-muted-foreground">
                      No files uploaded yet. PDFs you attach to topics are stored here.
                    </p>
                  )}
                </>
              )
            ) : (
              <Unavailable />
            )}
          </Panel>

          <Panel title="Who is connected" description="Open database connections right now.">
            {conns ? (
              <>
                <div className="mb-4 flex items-center justify-between gap-2 text-sm">
                  <span>
                    <strong className="font-semibold">{conns.open}</strong>{" "}
                    <span className="text-muted-foreground">of {conns.max} connections in use</span>
                  </span>
                  <LevelBadge level={levelOf(conns.open / conns.max)} />
                </div>
                <ul className="space-y-2.5">
                  {conns.byApp.map((c) => (
                    <li key={c.app} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 text-sm">
                      <span className="truncate">
                        {appName(c.app)}
                        {appName(c.app) !== c.app && <span className="ml-2 text-xs text-muted-foreground">{c.app}</span>}
                      </span>
                      <span className="tabular-nums">{c.n}</span>
                      <span className="col-span-2">
                        <RowBar fraction={c.n / (conns.byApp[0]?.n || 1)} />
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <Unavailable />
            )}
          </Panel>
        </div>
      </div>

      {/* ── Vercel ────────────────────────────────────────────────────────── */}
      <Panel
        className="mt-6"
        title="Hosting on Vercel"
        description="The live deployment, recent builds and scheduled jobs."
      >
        <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[1fr_1.4fr]">
          <div className="space-y-5">
            <div>
              <h3 className="mb-2 flex items-center gap-2 text-sm font-medium">
                <Rocket className="size-4 text-muted-foreground" aria-hidden="true" /> Running now
              </h3>
              {u.vercel.current ? (
                <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 rounded-xl bg-subtle p-4 text-sm">
                  <dt className="text-muted-foreground">Environment</dt>
                  <dd className="capitalize">{u.vercel.current.env}</dd>
                  {u.vercel.current.url && (
                    <>
                      <dt className="text-muted-foreground">Address</dt>
                      <dd className="truncate">{u.vercel.current.url}</dd>
                    </>
                  )}
                  {u.vercel.current.region && (
                    <>
                      <dt className="text-muted-foreground">Region</dt>
                      <dd>{u.vercel.current.region}</dd>
                    </>
                  )}
                  {u.vercel.current.commitSha && (
                    <>
                      <dt className="text-muted-foreground">Commit</dt>
                      <dd className="min-w-0">
                        <span className="font-mono text-xs">{u.vercel.current.commitSha.slice(0, 7)}</span>
                        {u.vercel.current.branch && (
                          <span className="text-muted-foreground"> on {u.vercel.current.branch}</span>
                        )}
                        {u.vercel.current.commitMessage && (
                          <span className="mt-0.5 block truncate text-muted-foreground">
                            {u.vercel.current.commitMessage.split("\n")[0]}
                          </span>
                        )}
                      </dd>
                    </>
                  )}
                </dl>
              ) : (
                <p className="rounded-xl bg-subtle p-4 text-sm text-muted-foreground">
                  Running locally, not on Vercel. Deployment details appear here on the live site.
                </p>
              )}
            </div>

            <div>
              <h3 className="mb-2 flex items-center gap-2 text-sm font-medium">
                <CalendarClock className="size-4 text-muted-foreground" aria-hidden="true" /> Scheduled jobs
              </h3>
              <ul className="divide-y rounded-xl border">
                {vercelConfig.crons.map((c) => (
                  <li key={c.path} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                    <span className="font-medium">{cronLabel(c.path)}</span>
                    <span className="text-right text-muted-foreground">{describeCron(c.schedule)}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div>
            <h3 className="mb-2 flex items-center gap-2 text-sm font-medium">
              <GitCommitHorizontal className="size-4 text-muted-foreground" aria-hidden="true" /> Recent deployments
            </h3>
            {u.vercel.deployments.ok ? (
              u.vercel.deployments.data.length === 0 ? (
                <Empty icon={Rocket} text="No deployments found for this project." />
              ) : (
                <ul className="divide-y rounded-xl border">
                  {u.vercel.deployments.data.map((d) => {
                    const buildSecs = d.readyAt && d.buildingAt ? Math.round((d.readyAt - d.buildingAt) / 1000) : null;
                    return (
                      <li key={d.id} className="flex items-start gap-3 px-4 py-3">
                        <DeployState state={d.state} />
                        <span className="min-w-0 flex-1">
                          <a
                            href={`https://${d.url}`}
                            target="_blank"
                            rel="noreferrer"
                            className="block truncate text-sm font-medium hover:text-primary"
                          >
                            {d.commitMessage?.split("\n")[0] || d.url}
                          </a>
                          <span className="block text-xs text-muted-foreground">
                            {d.target === "production" ? "Production" : "Preview"}
                            {d.branch && ` · ${d.branch}`}
                            {d.commitSha && (
                              <>
                                {" · "}
                                <span className="font-mono">{d.commitSha.slice(0, 7)}</span>
                              </>
                            )}
                            {buildSecs != null && ` · built in ${buildSecs < 90 ? `${buildSecs}s` : `${Math.round(buildSecs / 60)} min`}`}
                          </span>
                        </span>
                        <span className="shrink-0 text-xs text-muted-foreground">{timeAgo(d.createdAt)}</span>
                      </li>
                    );
                  })}
                </ul>
              )
            ) : u.vercel.deployments.error === "not-configured" ? (
              <div className="rounded-xl border border-dashed p-5 text-sm">
                <p className="font-medium">Connect Vercel to see builds here</p>
                <p className="mt-1 text-muted-foreground">
                  Add these environment variables in Vercel → your project → Settings → Environment Variables, then
                  redeploy:
                </p>
                <ul className="mt-3 space-y-2">
                  <li>
                    <code className="rounded bg-muted px-1.5 py-0.5 text-xs">VERCEL_TOKEN</code>{" "}
                    <span className="text-muted-foreground">
                      a token from{" "}
                      <a
                        href="https://vercel.com/account/settings/tokens"
                        target="_blank"
                        rel="noreferrer"
                        className="text-primary hover:underline"
                      >
                        Account settings → Tokens
                      </a>{" "}
                      (read access is enough)
                    </span>
                  </li>
                  <li>
                    <code className="rounded bg-muted px-1.5 py-0.5 text-xs">VERCEL_PROJECT_ID</code>{" "}
                    <span className="text-muted-foreground">from Project → Settings → General (starts with prj_)</span>
                  </li>
                  <li>
                    <code className="rounded bg-muted px-1.5 py-0.5 text-xs">VERCEL_TEAM_ID</code>{" "}
                    <span className="text-muted-foreground">only if the project belongs to a team</span>
                  </li>
                </ul>
              </div>
            ) : (
              <p className="rounded-xl bg-danger-soft p-4 text-sm text-danger-soft-foreground">
                Couldn&apos;t reach Vercel: {u.vercel.deployments.error}. Check VERCEL_TOKEN and VERCEL_PROJECT_ID.
              </p>
            )}
          </div>
        </div>
      </Panel>

      {/* ── What only the dashboards know ─────────────────────────────────── */}
      <section className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2">
        <OutLink
          href={supabaseUsage}
          icon={Database}
          title="Supabase bandwidth & billing"
          text={`Egress (data sent to visitors) is only counted by Supabase. ${u.plan.name === "free" ? "Free plan: 5 GB a month." : "Pro plan: 250 GB a month included."}`}
        />
        <OutLink
          href={vercelUsage}
          icon={Globe}
          title="Vercel bandwidth & function time"
          text="Page views, data transfer and server function time are counted by Vercel. Hobby plan: 100 GB transfer a month."
        />
      </section>
    </>
  );
}

function TableList({ tables, biggest }: { tables: TableUsage[]; biggest: number }) {
  return (
    <ul className="space-y-2.5">
      {tables.map((t) => (
        <li
          key={`${t.schema}.${t.name}`}
          className="grid grid-cols-[minmax(0,1fr)_auto_4.5rem] items-center gap-x-3 gap-y-1 text-sm"
          title={`${t.schema}.${t.name}: ${formatBytes(t.bytes)}, about ${formatNumber(t.rows)} rows`}
        >
          <span className="flex min-w-0 items-center gap-2">
            <span className="truncate font-mono text-[0.8125rem]">{t.name}</span>
            {t.schema !== "public" && (
              <span className="shrink-0 rounded-full bg-muted px-1.5 py-px text-[0.6875rem] text-muted-foreground">
                {t.schema}
              </span>
            )}
          </span>
          <span className="text-xs text-muted-foreground tabular-nums">{formatNumber(t.rows)} rows</span>
          <span className="text-right tabular-nums">{formatBytes(t.bytes)}</span>
          <span className="col-span-3">
            <RowBar fraction={t.bytes / biggest} />
          </span>
        </li>
      ))}
    </ul>
  );
}

function OutLink({
  href,
  icon: Icon,
  title,
  text,
}: {
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  text: string;
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="group flex items-start gap-3 rounded-xl border bg-card p-4 transition-colors hover:bg-subtle"
    >
      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-muted">
        <Icon className="size-4 text-muted-foreground" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5 text-sm font-medium group-hover:text-primary">
          {title} <ExternalLink className="size-3.5" aria-hidden="true" />
        </span>
        <span className="mt-0.5 block text-sm text-muted-foreground">{text}</span>
      </span>
    </a>
  );
}

function Unavailable() {
  return <p className="text-sm text-muted-foreground">Not available. The server couldn&apos;t read this part.</p>;
}

function Empty({ icon: Icon, text }: { icon: React.ComponentType<{ className?: string }>; text: string }) {
  return (
    <div className="flex flex-col items-center gap-2 py-6 text-center text-sm text-muted-foreground">
      <Icon className="size-6" aria-hidden="true" />
      {text}
    </div>
  );
}
