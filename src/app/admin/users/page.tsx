import Link from "next/link";
import { Activity, ChevronRight, ShoppingBag, UserCheck, UserPlus, Users } from "lucide-react";
import { PageHeader } from "@/components/admin/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { ago, dateFmt, dateTimeFmt, providerLabel } from "@/lib/admin/format";
import { listUsers, userFilterSchema, userStats, USERS_PAGE_SIZE, type UserFilter } from "@/lib/admin/users";
import { cn } from "@/lib/utils";

export const metadata = { title: "Users" };

const TABS: { status: UserFilter["status"]; label: string }[] = [
  { status: undefined, label: "All" },
  { status: "active", label: "Active today" },
  { status: "new", label: "New this week" },
  { status: "unverified", label: "Never signed in" },
  { status: "buyers", label: "Paying" },
  { status: "admins", label: "Admins" },
];

export default async function AdminUsersPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const f = userFilterSchema.parse(await searchParams);
  const [{ rows, total, page }, stats] = await Promise.all([listUsers(f), userStats()]);
  const pages = Math.max(1, Math.ceil(total / USERS_PAGE_SIZE));
  const now = Date.now();

  const qs = (overrides: Partial<Record<keyof UserFilter, string | number | undefined>>) => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...f, ...overrides })) if (v !== undefined && v !== "") params.set(k, String(v));
    const str = params.toString();
    return str ? `/admin/users?${str}` : "/admin/users";
  };

  const tiles = [
    { label: "Registered", value: stats.total, sub: `${stats.verified} have signed in`, icon: Users },
    { label: "New this week", value: stats.new7d, sub: `${stats.newToday} today`, icon: UserPlus },
    { label: "Active in the last hour", value: stats.activeHour, sub: `${stats.active24h} today · ${stats.active7d} this week`, icon: Activity },
    { label: "Paying students", value: stats.buyers, sub: "Own at least one bundle", icon: ShoppingBag },
  ];

  return (
    <>
      <PageHeader
        title="Users"
        description="Everyone who has registered. An account is created the first time someone asks for a sign-in code or signs in with Google."
        actions={
          <Button asChild variant="outline" size="sm">
            <Link href="/admin/activity?category=auth">
              <UserCheck /> Sign-in history
            </Link>
          </Button>
        }
      />

      <dl className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tiles.map(({ label, value, sub, icon: Icon }) => (
          <div key={label} className="rounded-xl border bg-card p-4">
            <dt className="flex items-center gap-2 text-sm text-muted-foreground">
              <Icon className="size-4" aria-hidden="true" /> {label}
            </dt>
            <dd className="mt-1 text-2xl font-semibold tabular-nums">{value.toLocaleString("en-IN")}</dd>
            <dd className="text-xs text-muted-foreground">{sub}</dd>
          </div>
        ))}
      </dl>

      <nav aria-label="Filter users" className="mb-3 flex flex-wrap gap-1">
        {TABS.map((t) => (
          <Link
            key={t.label}
            href={qs({ status: t.status, page: undefined })}
            aria-current={f.status === t.status ? "page" : undefined}
            className={cn(
              "rounded-lg px-3 py-1.5 text-sm font-medium",
              f.status === t.status ? "bg-card shadow-sm ring-1 ring-border" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {t.label}
          </Link>
        ))}
      </nav>

      <form method="get" className="mb-4 grid grid-cols-[minmax(0,1fr)] gap-2 rounded-xl border bg-card p-3 sm:grid-cols-[minmax(0,1fr)_12rem_auto] [&>*]:min-w-0">
        {f.status && <input type="hidden" name="status" value={f.status} />}
        <label className="sr-only" htmlFor="q">Search users</label>
        <Input id="q" name="q" placeholder="Search by email or name…" defaultValue={f.q} className="h-10" />
        <Select
          name="sort"
          aria-label="Sort"
          size="sm"
          defaultValue={f.sort ?? ""}
          emptyLabel="Newest first"
          options={[{ value: "seen", label: "Recently active first" }]}
        />
        <div className="flex gap-2">
          <Button type="submit" size="sm" className="h-10">Search</Button>
          <Button asChild variant="ghost" size="sm" className="h-10">
            <Link href="/admin/users">Reset</Link>
          </Button>
        </div>
      </form>

      <p className="mb-2 text-sm text-muted-foreground" aria-live="polite">
        {total.toLocaleString("en-IN")} {total === 1 ? "user" : "users"}
      </p>

      {rows.length === 0 ? (
        <div className="rounded-xl border border-dashed p-10 text-center text-muted-foreground">No users match.</div>
      ) : (
        <div className="relative overflow-x-auto rounded-xl border bg-card" tabIndex={0} role="region" aria-label="Users table">
          <table className="w-full text-sm">
            <thead className="border-b bg-muted/50 text-left text-xs tracking-wide text-muted-foreground uppercase">
              <tr>
                <th className="px-4 py-3 font-semibold">User</th>
                <th className="px-4 py-3 font-semibold">Registered</th>
                <th className="px-4 py-3 font-semibold">Last seen</th>
                <th className="px-4 py-3 text-right font-semibold">Tests</th>
                <th className="px-4 py-3 text-right font-semibold">Bundles</th>
                <th className="px-2 py-3"><span className="sr-only">Open</span></th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.map((u) => {
                // Recent activity and still signed in somewhere (a sign-out is recent activity too).
                const online = u.sessions > 0 && u.lastSeenAt && now - u.lastSeenAt.getTime() < 15 * 60 * 1000;
                const neverSignedIn = !u.confirmedAt && !u.lastSignInAt;
                return (
                  <tr key={u.id} className="relative align-top transition-colors hover:bg-subtle/60">
                    <td className="min-w-56 px-4 py-3">
                      <Link href={`/admin/users/${u.id}`} className="font-medium [overflow-wrap:anywhere] after:absolute after:inset-0 hover:text-primary">
                        {u.email ?? "(no email)"}
                      </Link>
                      <span className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                        {u.fullName && <span>{u.fullName}</span>}
                        {u.role === "admin" && <Badge variant="review">Admin</Badge>}
                        {u.providers.filter((p) => p !== "email").map((p) => (
                          <Badge key={p} variant="outline">{providerLabel(p)}</Badge>
                        ))}
                        {neverSignedIn && <Badge variant="warning">Never signed in</Badge>}
                      </span>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-muted-foreground">
                      <span title={dateTimeFmt.format(u.createdAt)}>{dateFmt.format(u.createdAt)}</span>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className="flex items-center gap-1.5" title={u.lastSeenAt ? dateTimeFmt.format(u.lastSeenAt) : undefined}>
                        {online && <span className="size-2 rounded-full bg-success" aria-hidden="true" />}
                        {online ? "Active now" : ago(u.lastSeenAt, now)}
                      </span>
                      {u.sessions > 0 && (
                        <span className="block text-xs text-muted-foreground">
                          Signed in on {u.sessions} {u.sessions === 1 ? "device" : "devices"}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">{u.testsSubmitted}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{u.paidBundles || <span className="text-muted-foreground">0</span>}</td>
                    <td className="px-2 py-3 text-muted-foreground">
                      <ChevronRight className="size-4" aria-hidden="true" />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {pages > 1 && (
        <nav aria-label="Pagination" className="mt-4 flex items-center justify-between text-sm">
          {page > 1 ? <Link className="font-medium text-primary hover:underline" href={qs({ page: page - 1 })}>← Previous</Link> : <span />}
          <span className="text-muted-foreground">Page {page} of {pages}</span>
          {page < pages ? <Link className="font-medium text-primary hover:underline" href={qs({ page: page + 1 })}>Next →</Link> : <span />}
        </nav>
      )}

      <p className="mt-6 text-xs text-muted-foreground">
        Last seen is the latest sign-in, session refresh (about hourly while the site is open) or logged action. “Signed in on”
        counts devices that haven’t signed out.
      </p>
    </>
  );
}
