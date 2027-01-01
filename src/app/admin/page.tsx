import Link from "next/link";
import { count, desc, eq, isNotNull, sql, sum } from "drizzle-orm";
import {
  Check,
  ClipboardCheck,
  FileJson,
  History,
  IndianRupee,
  Network,
  Package,
  ShieldAlert,
  ShoppingBag,
  Users,
} from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/admin/form";
import { PageHeader, Panel } from "@/components/admin/page-header";
import { Button } from "@/components/ui/button";
import { getDb, schema as s } from "@/db";
import { cn } from "@/lib/utils";
import { refreshSiteContent } from "@/lib/actions/admin/system";

export const metadata = { title: "Dashboard" };

const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });

export default async function AdminDashboard() {
  const db = getDb();
  const [[users], [attempts], [paid], [unverified], recent] = await Promise.all([
    db.select({ n: count() }).from(s.profiles),
    db.select({ n: count() }).from(s.attempts).where(isNotNull(s.attempts.submittedAt)),
    db
      .select({ n: count(), revenue: sum(s.purchases.amount) })
      .from(s.purchases)
      .where(eq(s.purchases.status, "paid")),
    db
      .select({ n: count() })
      .from(s.questions)
      .where(eq(s.questions.isVerified, false)),
    db
      .select({
        id: s.attempts.id,
        title: s.tests.title,
        score: s.attempts.score,
        maxScore: s.attempts.maxScore,
        submittedAt: s.attempts.submittedAt,
      })
      .from(s.attempts)
      .innerJoin(s.tests, eq(s.tests.id, s.attempts.testId))
      .where(isNotNull(s.attempts.submittedAt))
      .orderBy(desc(s.attempts.submittedAt))
      .limit(8),
  ]);
  const [[topicCount], [subjectCount], [paperCount], [bundleCount]] = await Promise.all([
    db.select({ n: count() }).from(s.topics),
    db.select({ n: count() }).from(s.subjects),
    db.select({ n: count() }).from(s.pyqPapers),
    db.select({ n: count() }).from(s.bundles),
  ]);
  const [{ n: attempts24h }] = await db
    .select({ n: count() })
    .from(s.attempts)
    .where(sql`${s.attempts.submittedAt} > now() - interval '24 hours'`);

  const stats = [
    { label: "Users", value: users.n, icon: Users, href: "/admin/users" },
    { label: "Attempts", value: attempts.n, sub: `${attempts24h} in last 24h`, icon: ClipboardCheck },
    { label: "Paid purchases", value: paid.n, icon: ShoppingBag },
    { label: "Revenue", value: inr.format(Number(paid.revenue ?? 0) / 100), icon: IndianRupee },
  ];

  return (
    <>
      <PageHeader
        title="Dashboard"
        description="Build the syllabus with notes and quick-check questions, then add previous papers. Most of it comes in as JSON from Claude."
        actions={
          <Button asChild size="sm">
            <Link href="/admin/import">
              <FileJson /> Add content
            </Link>
          </Button>
        }
      />

      <ol className="mb-6 grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {(
          [
            {
              n: 1,
              icon: Network,
              title: "Syllabus",
              status: `${subjectCount.n} subjects · ${topicCount.n} topics`,
              done: topicCount.n > 0,
              open: "/admin/exams",
              add: "/admin/import?type=syllabus",
              hint: "Subjects, topics, study notes and the five-question quick checks.",
            },
            {
              n: 2,
              icon: History,
              title: "Previous papers",
              status: `${paperCount.n} papers`,
              done: paperCount.n > 0,
              open: "/admin/pyq",
              add: "/admin/import?type=pyq",
              hint: "Each paper becomes a timed full test with analysis.",
            },
            {
              n: 3,
              icon: Package,
              title: "Paid bundles (optional)",
              status: `${bundleCount.n} bundles`,
              done: bundleCount.n > 0,
              open: "/admin/bundles",
              add: null,
              hint: "Only if you want to charge. Everything is free until you put it in a bundle.",
            },
          ] as const
        ).map((step) => (
          <li key={step.n} className="flex flex-col rounded-xl border bg-card p-4">
            <div className="flex items-center gap-3">
              <span
                className={cn(
                  "inline-flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold",
                  step.done ? "bg-success-soft text-success-soft-foreground" : "bg-muted",
                )}
              >
                {step.done ? <Check className="size-4" aria-label="Has content" /> : step.n}
              </span>
              <step.icon className="size-4 text-muted-foreground" aria-hidden="true" />
              <h2 className="font-medium">{step.title}</h2>
            </div>
            <p className="mt-2 text-sm text-muted-foreground">{step.hint}</p>
            <p className="mt-1 text-sm font-medium tabular-nums">{step.status}</p>
            <div className="mt-auto flex flex-wrap gap-2 pt-3">
              {step.add && (
                <Button asChild size="sm" variant={step.done ? "soft" : "primary"}>
                  <Link href={step.add}>
                    <FileJson /> Add JSON
                  </Link>
                </Button>
              )}
              <Button asChild size="sm" variant="ghost">
                <Link href={step.open}>Open</Link>
              </Button>
            </div>
          </li>
        ))}
      </ol>
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map(({ label, value, sub, icon: Icon, href }: (typeof stats)[number] & { href?: string }) => (
          <div key={label} className="relative rounded-xl border bg-card p-4 transition-colors has-[a:hover]:bg-subtle/60">
            <dt className="flex items-center gap-2 text-sm text-muted-foreground">
              <Icon className="size-4" aria-hidden="true" />{" "}
              {href ? (
                <Link href={href} className="after:absolute after:inset-0 hover:text-foreground">
                  {label}
                </Link>
              ) : (
                label
              )}
            </dt>
            <dd className="mt-1 text-2xl font-semibold tabular-nums">{value}</dd>
            {sub && <dd className="text-xs text-muted-foreground">{sub}</dd>}
          </div>
        ))}
      </dl>

      {unverified.n > 0 && (
        <Link
          href="/admin/questions?verified=no"
          className="mt-4 flex items-center gap-3 rounded-xl border border-warning-soft-foreground/20 bg-warning-soft p-4 text-warning-soft-foreground hover:opacity-90"
        >
          <ShieldAlert className="size-5 shrink-0" aria-hidden="true" />
          <span>
            <strong>{unverified.n}</strong> question{unverified.n === 1 ? "" : "s"} waiting for review. Only verified
            questions appear in practice and tests.
          </span>
        </Link>
      )}

      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Panel title="Recent attempts">
          {recent.length === 0 ? (
            <p className="text-sm text-muted-foreground">No attempts yet.</p>
          ) : (
            <ul className="divide-y text-sm">
              {recent.map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-3 py-2.5">
                  <Link href={`/results/${a.id}`} className="truncate hover:text-primary">
                    {a.title}
                  </Link>
                  <span className="shrink-0 tabular-nums text-muted-foreground">
                    {a.score}/{a.maxScore}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="Quick actions">
          <div className="flex flex-col gap-2">
            <Link href="/admin/settings" className="text-sm font-medium text-primary hover:underline">
              Edit the announcement and key dates
            </Link>
          </div>
          <div className="mt-5 border-t pt-4">
            <p className="mb-2 text-sm text-muted-foreground">
              Public pages are cached. Changes made here refresh them automatically; use this after editing the
              database directly.
            </p>
            <ActionForm action={refreshSiteContent}>
              <SubmitButton variant="outline" size="sm" pendingText="Refreshing…">
                Refresh site content
              </SubmitButton>
            </ActionForm>
          </div>
        </Panel>
      </div>
    </>
  );
}
