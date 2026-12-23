import "server-only";

import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { publicEnv } from "@/lib/env";

/*
 * Everything the Admin → Usage page shows. Database, file storage, sign-ins and connections are read live from
 * Postgres (the server connection is the database owner, so it can see the auth and storage schemas). Vercel
 * deployments come from Vercel's API only when VERCEL_TOKEN and VERCEL_PROJECT_ID are set.
 *
 * Each part is fetched on its own and fails on its own: a missing permission shows "not available" for that
 * card instead of breaking the page.
 */

export type PlanName = "free" | "pro";

/** Supabase plan quotas (docs: supabase.com/pricing). Pro values are the included amounts before overage. */
const PLANS: Record<PlanName, { label: string; dbBytes: number; storageBytes: number; mau: number }> = {
  free: { label: "Free", dbBytes: 500 * 1024 ** 2, storageBytes: 1024 ** 3, mau: 50_000 },
  pro: { label: "Pro", dbBytes: 8 * 1024 ** 3, storageBytes: 100 * 1024 ** 3, mau: 100_000 },
};

export function supabasePlan() {
  const name: PlanName = process.env.SUPABASE_PLAN?.toLowerCase() === "pro" ? "pro" : "free";
  return { name, ...PLANS[name] };
}

export function supabaseProjectRef(): string | null {
  const url = publicEnv.NEXT_PUBLIC_SUPABASE_URL;
  if (!url) return null;
  const host = new URL(url).hostname;
  return host.endsWith(".supabase.co") ? host.split(".")[0] : null;
}

type Result<T> = { ok: true; data: T } | { ok: false; error: string };

async function attempt<T>(fn: () => Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (e) {
    console.error("[usage]", e);
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

export type TableUsage = { schema: string; name: string; bytes: number; rows: number };
export type SchemaGroup = "app" | "auth" | "storage" | "other";

export type DatabaseUsage = {
  bytes: number;
  version: string;
  startedAt: string;
  tables: TableUsage[];
  /** Bytes per area; "other" is the rest of the database (system catalogs, other schemas, free space). */
  groups: Record<SchemaGroup, number>;
  cacheHitRatio: number | null;
};

export type StorageUsage = {
  buckets: { id: string; isPublic: boolean; files: number; bytes: number }[];
  largest: { bucket: string; name: string; bytes: number; createdAt: string }[];
  files: number;
  bytes: number;
};

export type AuthUsage = { total: number; active30d: number; new7d: number; signedInToday: number };
export type ConnectionUsage = { open: number; active: number; max: number; byApp: { app: string; n: number }[] };

function groupOf(schema: string): SchemaGroup {
  if (schema === "public") return "app";
  if (schema === "auth") return "auth";
  if (schema === "storage") return "storage";
  return "other";
}

async function database(): Promise<DatabaseUsage> {
  const db = getDb();
  const [[info], tables, [cache]] = await Promise.all([
    db.execute<{ bytes: string; version: string; started_at: string }>(sql`
      select pg_database_size(current_database())::bigint as bytes,
             current_setting('server_version') as version,
             pg_postmaster_start_time()::text as started_at`),
    db.execute<{ schema: string; name: string; bytes: string; rows: string }>(sql`
      select n.nspname as schema, c.relname as name,
             pg_total_relation_size(c.oid)::bigint as bytes,
             greatest(coalesce(st.n_live_tup, 0), c.reltuples, 0)::bigint as rows
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      left join pg_stat_all_tables st on st.relid = c.oid
      where c.relkind in ('r', 'p', 'm')
        and n.nspname not in ('pg_catalog', 'information_schema')
        and n.nspname not like 'pg_toast%'
        and n.nspname not like 'pg_temp%'
      order by bytes desc`),
    db.execute<{ ratio: string | null }>(sql`
      select sum(heap_blks_hit)::float / nullif(sum(heap_blks_hit) + sum(heap_blks_read), 0) as ratio
      from pg_statio_user_tables`),
  ]);

  const total = Number(info.bytes);
  const rows: TableUsage[] = tables.map((t) => ({
    schema: t.schema,
    name: t.name,
    bytes: Number(t.bytes),
    rows: Number(t.rows),
  }));
  const groups: Record<SchemaGroup, number> = { app: 0, auth: 0, storage: 0, other: 0 };
  for (const t of rows) {
    const g = groupOf(t.schema);
    if (g !== "other") groups[g] += t.bytes;
  }
  groups.other = Math.max(0, total - groups.app - groups.auth - groups.storage);

  return {
    bytes: total,
    version: info.version.split(" ")[0],
    startedAt: info.started_at,
    tables: rows,
    groups,
    cacheHitRatio: cache?.ratio == null ? null : Number(cache.ratio),
  };
}

async function storage(): Promise<StorageUsage> {
  const db = getDb();
  const [buckets, largest] = await Promise.all([
    db.execute<{ id: string; public: boolean; files: string; bytes: string }>(sql`
      select b.id, b.public,
             count(o.id)::bigint as files,
             coalesce(sum((o.metadata ->> 'size')::bigint), 0)::bigint as bytes
      from storage.buckets b
      left join storage.objects o on o.bucket_id = b.id
      group by b.id, b.public
      order by bytes desc, b.id`),
    db.execute<{ bucket: string; name: string; bytes: string; created_at: string }>(sql`
      select bucket_id as bucket, name, coalesce((metadata ->> 'size')::bigint, 0)::bigint as bytes,
             created_at::text as created_at
      from storage.objects
      order by bytes desc
      limit 6`),
  ]);
  const list = buckets.map((b) => ({ id: b.id, isPublic: b.public, files: Number(b.files), bytes: Number(b.bytes) }));
  return {
    buckets: list,
    largest: largest.map((o) => ({ bucket: o.bucket, name: o.name, bytes: Number(o.bytes), createdAt: o.created_at })),
    files: list.reduce((a, b) => a + b.files, 0),
    bytes: list.reduce((a, b) => a + b.bytes, 0),
  };
}

async function auth(): Promise<AuthUsage> {
  const [row] = await getDb().execute<{ total: string; active30d: string; new7d: string; today: string }>(sql`
    select count(*)::bigint as total,
           count(*) filter (where last_sign_in_at > now() - interval '30 days')::bigint as active30d,
           count(*) filter (where created_at > now() - interval '7 days')::bigint as new7d,
           count(*) filter (where last_sign_in_at > now() - interval '24 hours')::bigint as today
    from auth.users`);
  return {
    total: Number(row.total),
    active30d: Number(row.active30d),
    new7d: Number(row.new7d),
    signedInToday: Number(row.today),
  };
}

async function connections(): Promise<ConnectionUsage> {
  const db = getDb();
  const [[row], byApp] = await Promise.all([
    db.execute<{ open: string; active: string; max: string }>(sql`
      select count(*)::bigint as open,
             count(*) filter (where state = 'active')::bigint as active,
             current_setting('max_connections')::int as max
      from pg_stat_activity
      where backend_type = 'client backend'`),
    db.execute<{ app: string; n: string }>(sql`
      select coalesce(nullif(application_name, ''), usename::text, 'unknown') as app, count(*)::bigint as n
      from pg_stat_activity
      where backend_type = 'client backend'
      group by 1
      order by n desc
      limit 6`),
  ]);
  return {
    open: Number(row.open),
    active: Number(row.active),
    max: Number(row.max),
    byApp: byApp.map((r) => ({ app: r.app, n: Number(r.n) })),
  };
}

// ── Vercel ─────────────────────────────────────────────────────────────────────

export type Deployment = {
  id: string;
  url: string;
  state: string;
  target: string | null;
  createdAt: number;
  readyAt: number | null;
  buildingAt: number | null;
  commitMessage: string | null;
  commitSha: string | null;
  branch: string | null;
};

export type VercelInfo = {
  /** This running deployment, from Vercel's system environment variables (null when not on Vercel). */
  current: {
    env: string;
    region: string | null;
    url: string | null;
    commitSha: string | null;
    commitMessage: string | null;
    branch: string | null;
  } | null;
  /** Recent deployments from the Vercel API, or why they are missing. */
  deployments: Result<Deployment[]> | { ok: false; error: "not-configured" };
};

async function vercelDeployments(): Promise<VercelInfo["deployments"]> {
  const token = process.env.VERCEL_TOKEN;
  const projectId = process.env.VERCEL_PROJECT_ID;
  if (!token || !projectId) return { ok: false, error: "not-configured" };
  return attempt(async () => {
    const params = new URLSearchParams({ projectId, limit: "8" });
    if (process.env.VERCEL_TEAM_ID) params.set("teamId", process.env.VERCEL_TEAM_ID);
    const res = await fetch(`https://api.vercel.com/v6/deployments?${params}`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(6000),
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`Vercel API answered ${res.status}`);
    const json = (await res.json()) as {
      deployments: {
        uid: string;
        url: string;
        state?: string;
        readyState?: string;
        target?: string | null;
        created: number;
        ready?: number;
        buildingAt?: number;
        meta?: Record<string, string | undefined>;
      }[];
    };
    return json.deployments.map((d) => ({
      id: d.uid,
      url: d.url,
      state: d.state ?? d.readyState ?? "UNKNOWN",
      target: d.target ?? null,
      createdAt: d.created,
      readyAt: d.ready ?? null,
      buildingAt: d.buildingAt ?? null,
      commitMessage: d.meta?.githubCommitMessage ?? null,
      commitSha: d.meta?.githubCommitSha ?? null,
      branch: d.meta?.githubCommitRef ?? null,
    }));
  });
}

function currentDeployment(): VercelInfo["current"] {
  if (!process.env.VERCEL) return null;
  return {
    env: process.env.VERCEL_ENV ?? "production",
    region: process.env.VERCEL_REGION ?? null,
    url: process.env.VERCEL_PROJECT_PRODUCTION_URL ?? process.env.VERCEL_URL ?? null,
    commitSha: process.env.VERCEL_GIT_COMMIT_SHA ?? null,
    commitMessage: process.env.VERCEL_GIT_COMMIT_MESSAGE ?? null,
    branch: process.env.VERCEL_GIT_COMMIT_REF ?? null,
  };
}

export async function getUsage() {
  const [db, files, users, conns, deployments] = await Promise.all([
    attempt(database),
    attempt(storage),
    attempt(auth),
    attempt(connections),
    vercelDeployments(),
  ]);
  return {
    plan: supabasePlan(),
    projectRef: supabaseProjectRef(),
    database: db,
    storage: files,
    auth: users,
    connections: conns,
    vercel: { current: currentDeployment(), deployments } satisfies VercelInfo,
    measuredAt: new Date(),
  };
}

export type Usage = Awaited<ReturnType<typeof getUsage>>;
