import "server-only";

import { and, count, desc, eq, gte, ilike, isNull, lte, or, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema as s } from "@/db";
import { AUDIT_CATEGORIES } from "@/db/schema";

/*
 * Admin views of accounts and the audit log. Accounts live in auth.users (Supabase Auth); the app's
 * database role can read the auth schema, as the purchases page already does.
 *
 * "Last seen" is the latest of: the last sign-in, the last time a signed-in session was refreshed
 * (browsers refresh it about once an hour while the site is open), and the last logged action.
 */

export const USERS_PAGE_SIZE = 50;
export const ACTIVITY_PAGE_SIZE = 50;

const esc = (v: string) => `%${v.replace(/[%_\\]/g, "\\$&")}%`;

// ── Users ────────────────────────────────────────────────────────

export const USER_STATUSES = ["active", "new", "unverified", "buyers", "admins"] as const;
export const USER_SORTS = ["joined", "seen"] as const;

export const userFilterSchema = z.object({
  q: z.string().trim().max(200).optional().catch(undefined),
  status: z.enum(USER_STATUSES).optional().catch(undefined),
  sort: z.enum(USER_SORTS).optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(10_000).optional().catch(undefined),
});
export type UserFilter = z.infer<typeof userFilterSchema>;

export type UserRow = {
  id: string;
  email: string | null;
  fullName: string | null;
  role: "user" | "admin";
  providers: string[];
  createdAt: Date;
  confirmedAt: Date | null;
  lastSignInAt: Date | null;
  lastSeenAt: Date | null;
  sessions: number;
  paidBundles: number;
  testsSubmitted: number;
};

/** One row per account with what an admin needs at a glance. */
const userBase = sql`
  with sess as (
    select se.user_id,
           count(*) filter (where se.not_after is null or se.not_after > now())::int as live,
           max(greatest(se.updated_at, coalesce((to_jsonb(se)->>'refreshed_at')::timestamptz, se.updated_at))) as last_refresh
    from auth.sessions se
    group by se.user_id
  ),
  act as (
    select actor_id, max(created_at) as last_at
    from public.audit_logs
    where actor_id is not null
    group by actor_id
  ),
  base as (
    select u.id,
           u.email,
           p.full_name,
           coalesce(p.role::text, 'user') as role,
           coalesce(
             array(select jsonb_array_elements_text(coalesce(u.raw_app_meta_data->'providers', jsonb_build_array(u.raw_app_meta_data->>'provider')))),
             '{}'::text[]
           ) as providers,
           u.created_at,
           u.email_confirmed_at,
           u.last_sign_in_at,
           nullif(greatest(
             coalesce(u.last_sign_in_at, '-infinity'),
             coalesce(sess.last_refresh, '-infinity'),
             coalesce(act.last_at, '-infinity')
           ), '-infinity') as last_seen_at,
           coalesce(sess.live, 0) as sessions,
           (select count(*)::int from public.purchases pu where pu.user_id = u.id and pu.status = 'paid') as paid_bundles,
           (select count(*)::int from public.attempts a where a.user_id = u.id and a.submitted_at is not null) as tests_submitted
    from auth.users u
    left join public.profiles p on p.id = u.id
    left join sess on sess.user_id = u.id
    left join act on act.actor_id = u.id
    where u.deleted_at is null
  )`;

function userWhere(f: UserFilter): SQL {
  const parts: SQL[] = [sql`true`];
  if (f.q) parts.push(sql`(b.email ilike ${esc(f.q)} or b.full_name ilike ${esc(f.q)} or b.id::text = ${f.q})`);
  switch (f.status) {
    case "active":
      parts.push(sql`b.last_seen_at > now() - interval '24 hours'`);
      break;
    case "new":
      parts.push(sql`b.created_at > now() - interval '7 days'`);
      break;
    case "unverified":
      parts.push(sql`b.email_confirmed_at is null and b.last_sign_in_at is null`);
      break;
    case "buyers":
      parts.push(sql`b.paid_bundles > 0`);
      break;
    case "admins":
      parts.push(sql`b.role = 'admin'`);
      break;
  }
  return sql.join(parts, sql` and `);
}

type RawUser = {
  id: string;
  email: string | null;
  full_name: string | null;
  role: "user" | "admin";
  providers: string[] | null;
  created_at: string | Date;
  email_confirmed_at: string | Date | null;
  last_sign_in_at: string | Date | null;
  last_seen_at: string | Date | null;
  sessions: number;
  paid_bundles: number;
  tests_submitted: number;
};

const toDate = (v: string | Date | null) => (v == null ? null : v instanceof Date ? v : new Date(v));

function mapUser(r: RawUser): UserRow {
  return {
    id: r.id,
    email: r.email,
    fullName: r.full_name,
    role: r.role,
    providers: (r.providers ?? []).filter(Boolean),
    createdAt: toDate(r.created_at)!,
    confirmedAt: toDate(r.email_confirmed_at),
    lastSignInAt: toDate(r.last_sign_in_at),
    lastSeenAt: toDate(r.last_seen_at),
    sessions: Number(r.sessions),
    paidBundles: Number(r.paid_bundles),
    testsSubmitted: Number(r.tests_submitted),
  };
}

export async function listUsers(f: UserFilter) {
  const db = getDb();
  const page = f.page ?? 1;
  const order = f.sort === "seen" ? sql`b.last_seen_at desc nulls last, b.created_at desc` : sql`b.created_at desc`;
  const where = userWhere(f);
  const [rows, [{ n }]] = await Promise.all([
    db.execute<RawUser>(
      sql`${userBase} select * from base b where ${where} order by ${order} limit ${USERS_PAGE_SIZE} offset ${(page - 1) * USERS_PAGE_SIZE}`,
    ),
    db.execute<{ n: number }>(sql`${userBase} select count(*)::int as n from base b where ${where}`),
  ]);
  return { rows: [...rows].map(mapUser), total: Number(n), page };
}

export async function userStats() {
  const [row] = await getDb().execute<{
    total: number;
    verified: number;
    new_7d: number;
    new_today: number;
    active_hour: number;
    active_24h: number;
    active_7d: number;
    buyers: number;
  }>(sql`${userBase}
    select count(*)::int as total,
           count(*) filter (where b.email_confirmed_at is not null or b.last_sign_in_at is not null)::int as verified,
           count(*) filter (where b.created_at > now() - interval '7 days')::int as new_7d,
           count(*) filter (where b.created_at > date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata')::int as new_today,
           count(*) filter (where b.last_seen_at > now() - interval '1 hour')::int as active_hour,
           count(*) filter (where b.last_seen_at > now() - interval '24 hours')::int as active_24h,
           count(*) filter (where b.last_seen_at > now() - interval '7 days')::int as active_7d,
           count(*) filter (where b.paid_bundles > 0)::int as buyers
    from base b`);
  return {
    total: Number(row.total),
    verified: Number(row.verified),
    new7d: Number(row.new_7d),
    newToday: Number(row.new_today),
    activeHour: Number(row.active_hour),
    active24h: Number(row.active_24h),
    active7d: Number(row.active_7d),
    buyers: Number(row.buyers),
  };
}

export async function emailOf(id: string) {
  const [row] = await getDb().execute<{ email: string | null }>(sql`select email from auth.users where id = ${id}`);
  return row?.email ?? "Deleted user";
}

export async function getUserDetail(id: string) {
  const db = getDb();
  const [raw] = await db.execute<RawUser>(sql`${userBase} select * from base b where b.id = ${id}`);
  if (!raw) return null;
  const user = mapUser(raw);

  const [sessions, signIns, purchases, [counts]] = await Promise.all([
    db.execute<{ row: Record<string, unknown> }>(
      sql`select to_jsonb(se) as row from auth.sessions se where se.user_id = ${id} order by se.updated_at desc nulls last limit 20`,
    ),
    // Sign-in codes are checked on our server, so Supabase records the server as the session's device.
    // The matching sign-in in the audit log has the student's real browser and IP.
    db
      .select({ at: s.auditLogs.createdAt, ip: s.auditLogs.ip, userAgent: s.auditLogs.userAgent })
      .from(s.auditLogs)
      .where(and(eq(s.auditLogs.actorId, id), sql`${s.auditLogs.action} in ('auth.sign_in', 'auth.sign_up')`, eq(s.auditLogs.ok, true)))
      .orderBy(desc(s.auditLogs.createdAt))
      .limit(200),
    db
      .select({
        id: s.purchases.id,
        bundle: s.bundles.title,
        status: s.purchases.status,
        method: s.purchases.method,
        amount: s.purchases.amount,
        createdAt: s.purchases.createdAt,
      })
      .from(s.purchases)
      .innerJoin(s.bundles, eq(s.bundles.id, s.purchases.bundleId))
      .where(eq(s.purchases.userId, id))
      .orderBy(desc(s.purchases.createdAt)),
    db.execute<{ sign_ins: number; written: number; topics_done: number; reports: number; bookmarks: number }>(sql`
      select
        (select count(*)::int from public.audit_logs l where l.actor_id = ${id} and l.action in ('auth.sign_in', 'auth.sign_up') and l.ok) as sign_ins,
        (select count(*)::int from public.descriptive_attempts d where d.user_id = ${id} and d.submitted_at is not null) as written,
        (select count(*)::int from public.topic_progress t where t.user_id = ${id} and t.completed) as topics_done,
        (select count(*)::int from public.question_reports r where r.user_id = ${id}) as reports,
        (select count(*)::int from public.ca_bookmarks b where b.user_id = ${id}) as bookmarks`),
  ]);

  const date = (v: unknown) => (typeof v === "string" && v ? new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(v) ? v : `${v}Z`) : null);
  return {
    user,
    sessions: [...sessions].map(({ row }) => {
      const createdAt = date(row.created_at);
      const match = createdAt
        ? signIns.find((x) => Math.abs(x.at.getTime() - createdAt.getTime()) < 2 * 60 * 1000)
        : undefined;
      return {
        id: String(row.id),
        createdAt,
        lastUsedAt: date(row.refreshed_at) ?? date(row.updated_at),
        expiresAt: date(row.not_after),
        userAgent: match ? match.userAgent : null,
        ip: match ? match.ip : null,
        known: Boolean(match),
      };
    }),
    purchases,
    counts: {
      signIns: Number(counts.sign_ins),
      written: Number(counts.written),
      topicsDone: Number(counts.topics_done),
      reports: Number(counts.reports),
      bookmarks: Number(counts.bookmarks),
    },
  };
}

// ── Activity (audit log) ─────────────────────────────────────────

export const activityFilterSchema = z.object({
  q: z.string().trim().max(200).optional().catch(undefined),
  category: z.enum(AUDIT_CATEGORIES).optional().catch(undefined),
  user: z.uuid().optional().catch(undefined),
  outcome: z.enum(["failed"]).optional().catch(undefined),
  from: z.iso.date().optional().catch(undefined),
  to: z.iso.date().optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(10_000).optional().catch(undefined),
});
export type ActivityFilter = z.infer<typeof activityFilterSchema>;

const L = s.auditLogs;

/** Everything that happened to or by one account: their own actions, admin actions on them, failed sign-ins with their email. */
function forUser(userId: string): SQL {
  return or(
    eq(L.actorId, userId),
    and(eq(L.targetType, "user"), eq(L.targetId, userId)),
    and(
      isNull(L.actorId),
      sql`${L.actorEmail} = (select lower(u.email) from auth.users u where u.id = ${userId})`,
    ),
  )!;
}

function activityWhere(f: ActivityFilter): SQL | undefined {
  const where: SQL[] = [];
  if (f.category) where.push(eq(L.category, f.category));
  if (f.user) where.push(forUser(f.user));
  if (f.outcome === "failed") where.push(eq(L.ok, false));
  // Dates are IST calendar days.
  if (f.from) where.push(gte(L.createdAt, sql`(${f.from}::date)::timestamp at time zone 'Asia/Kolkata'`));
  if (f.to) where.push(lte(L.createdAt, sql`((${f.to}::date + 1)::timestamp at time zone 'Asia/Kolkata')`));
  if (f.q) {
    const term = esc(f.q);
    where.push(
      or(
        ilike(L.actorEmail, term),
        ilike(L.action, term),
        ilike(L.summary, term),
        ilike(L.ip, term),
        eq(L.targetId, f.q),
        sql`exists (select 1 from auth.users u where u.id = ${L.actorId} and u.email ilike ${term})`,
      )!,
    );
  }
  return where.length ? and(...where) : undefined;
}

const activityColumns = {
  id: L.id,
  createdAt: L.createdAt,
  actorId: L.actorId,
  // Webhook rows know the student's id but not their email: fill it in from auth.users.
  actorEmail: sql<string | null>`coalesce(${L.actorEmail}, (select u.email from auth.users u where u.id = ${L.actorId}))`,
  actorRole: sql<string | null>`(select p.role::text from public.profiles p where p.id = ${L.actorId})`,
  category: L.category,
  action: L.action,
  targetType: L.targetType,
  targetId: L.targetId,
  summary: L.summary,
  metadata: L.metadata,
  ok: L.ok,
  ip: L.ip,
  userAgent: L.userAgent,
};

export async function listActivity(f: ActivityFilter) {
  const db = getDb();
  const page = f.page ?? 1;
  const where = activityWhere(f);
  const [rows, [{ n }]] = await Promise.all([
    db
      .select(activityColumns)
      .from(L)
      .where(where)
      .orderBy(desc(L.createdAt), desc(L.id))
      .limit(ACTIVITY_PAGE_SIZE)
      .offset((page - 1) * ACTIVITY_PAGE_SIZE),
    db.select({ n: count() }).from(L).where(where),
  ]);
  return { rows, total: Number(n), page };
}
export type ActivityRow = Awaited<ReturnType<typeof listActivity>>["rows"][number];

export async function recentActivityFor(userId: string, limit = 50) {
  return getDb()
    .select(activityColumns)
    .from(L)
    .where(forUser(userId))
    .orderBy(desc(L.createdAt), desc(L.id))
    .limit(limit);
}

export async function activityCounts24h() {
  const rows = await getDb()
    .select({ category: L.category, n: count(), failed: sql<number>`count(*) filter (where not ${L.ok})`.mapWith(Number) })
    .from(L)
    .where(sql`${L.createdAt} > now() - interval '24 hours'`)
    .groupBy(L.category);
  return rows.map((r) => ({ category: r.category, n: Number(r.n), failed: r.failed }));
}

export const EXPORT_LIMIT = 20_000;

export async function exportActivity(f: ActivityFilter) {
  return getDb()
    .select(activityColumns)
    .from(L)
    .where(activityWhere(f))
    .orderBy(desc(L.createdAt), desc(L.id))
    .limit(EXPORT_LIMIT);
}
