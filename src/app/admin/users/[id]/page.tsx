import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { ActivityList } from "@/components/admin/activity-list";
import { PageHeader, Panel } from "@/components/admin/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ago, dateFmt, dateTimeFmt, deviceLabel, providerLabel } from "@/lib/admin/format";
import { getUserDetail, recentActivityFor } from "@/lib/admin/users";

export const metadata = { title: "User" };

export default async function AdminUserPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const [detail, activity] = await Promise.all([getUserDetail(id), recentActivityFor(id, 60)]);
  if (!detail) notFound();
  const { user, sessions, purchases, counts } = detail;
  const now = Date.now();
  const neverSignedIn = !user.confirmedAt && !user.lastSignInAt;

  const facts: { label: string; value: React.ReactNode; title?: string }[] = [
    { label: "Registered", value: dateFmt.format(user.createdAt), title: dateTimeFmt.format(user.createdAt) },
    {
      label: "Last signed in",
      value: user.lastSignInAt ? ago(user.lastSignInAt, now) : "Never",
      title: user.lastSignInAt ? dateTimeFmt.format(user.lastSignInAt) : undefined,
    },
    { label: "Last seen", value: ago(user.lastSeenAt, now), title: user.lastSeenAt ? dateTimeFmt.format(user.lastSeenAt) : undefined },
    { label: "Signs in with", value: user.providers.map(providerLabel).join(", ") || "—" },
    { label: "Sign-ins logged", value: counts.signIns },
    { label: "Tests submitted", value: user.testsSubmitted },
    { label: "Written answers", value: counts.written },
    { label: "Topics done", value: counts.topicsDone },
    { label: "Saved news items", value: counts.bookmarks },
    { label: "Questions reported", value: counts.reports },
  ];

  return (
    <>
      <PageHeader
        back={{ href: "/admin/users", label: "Users" }}
        title={user.email ?? "(no email)"}
        description={
          <span className="flex flex-wrap items-center gap-2">
            {user.fullName && <span>{user.fullName}</span>}
            {user.role === "admin" ? <Badge variant="review">Admin</Badge> : <Badge>Student</Badge>}
            {neverSignedIn && <Badge variant="warning">Never signed in</Badge>}
            <span className="font-mono text-xs">{user.id}</span>
          </span>
        }
        actions={
          <Button asChild variant="outline" size="sm">
            <Link href={`/admin/activity?user=${user.id}`}>All activity</Link>
          </Button>
        }
      />

      {neverSignedIn && (
        <p className="mb-4 rounded-xl bg-warning-soft p-4 text-sm text-warning-soft-foreground">
          This person asked for a sign-in code but never entered it, so they have registered without signing in.
        </p>
      )}

      <dl className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        {facts.map((x) => (
          <div key={x.label} className="rounded-xl border bg-card p-3">
            <dt className="text-xs text-muted-foreground">{x.label}</dt>
            <dd className="mt-0.5 font-medium tabular-nums" title={x.title}>
              {x.value}
            </dd>
          </div>
        ))}
      </dl>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <section aria-labelledby="activity-heading" className="min-w-0">
          <h2 id="activity-heading" className="mb-3 font-medium">
            Recent activity
          </h2>
          <ActivityList rows={activity} showActor={false} empty="Nothing logged for this user yet." />
          {activity.length >= 60 && (
            <Link href={`/admin/activity?user=${user.id}`} className="mt-3 inline-block text-sm font-medium text-primary hover:underline">
              See all activity →
            </Link>
          )}
        </section>

        <div className="space-y-6">
          <Panel title="Signed-in devices" description="Sessions that haven’t signed out. Most recent first.">
            {sessions.length === 0 ? (
              <p className="text-sm text-muted-foreground">Not signed in anywhere.</p>
            ) : (
              <ul className="divide-y text-sm">
                {sessions.map((se) => (
                  <li key={se.id} className="py-2.5 first:pt-0 last:pb-0">
                    <p className="font-medium">{se.known ? deviceLabel(se.userAgent) : "Device not recorded"}</p>
                    <p className="text-xs text-muted-foreground">
                      {se.ip && <>{se.ip} · </>}
                      Signed in {se.createdAt ? dateFmt.format(se.createdAt) : "—"} · last used{" "}
                      <span title={se.lastUsedAt ? dateTimeFmt.format(se.lastUsedAt) : undefined}>{ago(se.lastUsedAt, now).toLowerCase()}</span>
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel title="Purchases">
            {purchases.length === 0 ? (
              <p className="text-sm text-muted-foreground">No purchases.</p>
            ) : (
              <ul className="divide-y text-sm">
                {purchases.map((p) => (
                  <li key={p.id} className="flex items-start justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                    <span className="min-w-0">
                      <span className="block font-medium">{p.bundle}</span>
                      <span className="text-xs text-muted-foreground">
                        {dateTimeFmt.format(p.createdAt)} · {p.method === "manual" ? "Granted" : p.method === "demo" ? "Demo" : `₹${(p.amount / 100).toFixed(2)}`}
                      </span>
                    </span>
                    <Badge className="capitalize" variant={p.status === "paid" ? "success" : p.status === "failed" ? "danger" : p.status === "refunded" ? "warning" : "neutral"}>
                      {p.status}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      </div>
    </>
  );
}
