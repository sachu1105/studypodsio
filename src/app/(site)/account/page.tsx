import type { Metadata } from "next";
import Link from "next/link";
import { and, desc, eq, isNotNull, sql } from "drizzle-orm";
import { ChevronRight, Package } from "lucide-react";
import { AccountLetters } from "@/components/feedback/account-letters";
import { InstallCard } from "@/components/install/install-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getDb, schema as s } from "@/db";
import { signOut } from "@/app/(auth)/login/actions";
import { displayName, getProfile, requireUser } from "@/lib/auth";
import { InlineMd } from "@/components/content/inline-md";
import { getDescriptiveHistory } from "@/lib/descriptive";
import { getUserProgress } from "@/lib/progress";
import { finaliseExpiredAttempts } from "@/lib/tests";
import { fmtNum } from "@/lib/utils";
import { examHref, features } from "@/lib/site";

export const metadata: Metadata = { title: "My account", robots: { index: false } };
export const dynamic = "force-dynamic";

const dateFmt = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Asia/Kolkata",
});

export default async function AccountPage() {
  const user = await requireUser("/account");
  await finaliseExpiredAttempts(user.id);
  const db = getDb();

  const [profile, attempts, purchases, written, papers, progress] = await Promise.all([
    getProfile(),
    db
      .select({
        id: s.attempts.id,
        title: s.tests.title,
        submittedAt: s.attempts.submittedAt,
        score: s.attempts.score,
        maxScore: s.attempts.maxScore,
        correct: s.attempts.correct,
        wrong: s.attempts.wrong,
      })
      .from(s.attempts)
      .innerJoin(s.tests, eq(s.tests.id, s.attempts.testId))
      .leftJoin(s.pyqPapers, eq(s.pyqPapers.id, s.tests.pyqPaperId))
      .where(
        and(
          eq(s.attempts.userId, user.id),
          isNotNull(s.attempts.submittedAt),
          sql`${s.pyqPapers.paperType} is distinct from 'descriptive'`,
        ),
      )
      .orderBy(desc(s.attempts.submittedAt))
      .limit(50),
    db
      .select({
        id: s.purchases.id,
        title: s.bundles.title,
        amount: s.purchases.amount,
        createdAt: s.purchases.createdAt,
        method: s.purchases.method,
      })
      .from(s.purchases)
      .innerJoin(s.bundles, eq(s.bundles.id, s.purchases.bundleId))
      .where(and(eq(s.purchases.userId, user.id), eq(s.purchases.status, "paid")))
      .orderBy(desc(s.purchases.createdAt)),
    getDescriptiveHistory(user.id, 30),
    db
      .select({
        id: s.attempts.id,
        year: s.pyqPapers.year,
        submittedAt: s.attempts.submittedAt,
        score: s.attempts.score,
        maxScore: s.attempts.maxScore,
      })
      .from(s.attempts)
      .innerJoin(s.tests, eq(s.tests.id, s.attempts.testId))
      .innerJoin(
        s.pyqPapers,
        and(eq(s.pyqPapers.id, s.tests.pyqPaperId), eq(s.pyqPapers.paperType, "descriptive")),
      )
      .where(and(eq(s.attempts.userId, user.id), isNotNull(s.attempts.submittedAt)))
      .orderBy(desc(s.attempts.submittedAt))
      .limit(10),
    getUserProgress(user.id),
  ]);
  const standalone = written.filter((w) => !w.testAttemptId).slice(0, 10);

  const name = profile?.fullName || displayName(user);

  return (
    <div className="container-page py-8 sm:py-10">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-medium tracking-tight sm:text-3xl">Hi, {name}</h1>
          <p className="mt-1 text-muted-foreground">{user.email}</p>
        </div>
        <form action={signOut}>
          <Button variant="outline" size="sm" type="submit">
            Sign out
          </Button>
        </form>
      </div>

      <InstallCard />

      {profile?.role === "admin" && <AccountLetters isAdmin />}

      <section aria-labelledby="progress-heading" className="mt-8">
        <h2 id="progress-heading" className="mb-3 text-lg font-medium">
          Your progress
        </h2>
        <ul className="grid gap-3 sm:grid-cols-3">
          {progress.subjects.map((sub) => {
            const acc = sub.answered ? Math.round((sub.correct / sub.answered) * 100) : null;
            return (
              <li key={sub.id} className="rounded-2xl border bg-card p-4">
                <p className="leading-snug font-medium">{sub.name}</p>
                <div className="mt-3 space-y-3 text-sm">
                  {features.syllabus && (
                    <div>
                      <p className="flex justify-between gap-2">
                        <span className="text-muted-foreground">Topics done</span>
                        <span className="tabular-nums">
                          {sub.completed}/{sub.topics}
                        </span>
                      </p>
                      <div
                        className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted"
                        aria-hidden="true"
                      >
                        <div
                          className="h-full rounded-full bg-primary"
                          style={{
                            width: `${sub.topics ? (sub.completed / sub.topics) * 100 : 0}%`,
                          }}
                        />
                      </div>
                    </div>
                  )}
                  <p className="flex justify-between gap-2">
                    <span className="text-muted-foreground">Accuracy</span>
                    <span className="tabular-nums">
                      {acc === null ? (
                        <span className="text-muted-foreground">No answers yet</span>
                      ) : (
                        `${acc}% of ${sub.answered}`
                      )}
                    </span>
                  </p>
                </div>
              </li>
            );
          })}
        </ul>

        {progress.weak.length > 0 && (
          <div className="mt-6">
            <h3 className="font-medium">Topics to work on</h3>
            <p className="text-sm text-muted-foreground">Your lowest accuracy in papers so far.</p>
            <ul className="mt-3 divide-y rounded-xl border bg-card">
              {progress.weak.map((t) => (
                <li key={t.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                  <span className="min-w-0 flex-1">
                    {features.syllabus ? (
                      <Link
                        href={`/exams/${progress.examSlug}/${t.slug}`}
                        className="block font-medium hover:text-primary hover:underline"
                      >
                        {t.title}
                      </Link>
                    ) : (
                      <span className="block font-medium">{t.title}</span>
                    )}
                    <span className="text-sm text-muted-foreground">
                      {t.subjectName} · {Math.round(t.accuracy * 100)}% ({t.correct}/{t.answered}{" "}
                      correct)
                    </span>
                  </span>
                  {features.syllabus && (
                    <Button asChild variant="soft" size="sm">
                      <Link href={`/exams/${progress.examSlug}/${t.slug}#practice`}>
                        Revise this topic
                      </Link>
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <div className="mt-10 grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[1.5fr_1fr]">
        <section id="attempts" aria-labelledby="attempts-heading" className="scroll-mt-24">
          <h2 id="attempts-heading" className="mb-3 text-lg font-medium">
            My attempts
          </h2>
          {attempts.length === 0 ? (
            <div className="rounded-xl border border-dashed p-8 text-center">
              <p className="text-muted-foreground">
                You haven&apos;t attempted a previous year paper yet.
              </p>
              <Button asChild className="mt-4">
                <Link href="/pyq">See previous year papers</Link>
              </Button>
            </div>
          ) : (
            <ul className="divide-y rounded-xl border bg-card">
              {attempts.map((a) => {
                const pct = a.maxScore
                  ? Math.max(0, Math.round(((a.score ?? 0) / a.maxScore) * 100))
                  : 0;
                return (
                  <li key={a.id}>
                    <Link
                      href={`/results/${a.id}`}
                      className="flex min-h-16 items-center gap-4 px-4 py-3 hover:bg-muted/50"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{a.title}</span>
                        <span className="text-sm text-muted-foreground">
                          {a.submittedAt ? dateFmt.format(a.submittedAt) : ""} · {a.correct ?? 0}{" "}
                          correct, {a.wrong ?? 0} wrong
                        </span>
                      </span>
                      <span className="text-right">
                        <span className="block font-semibold tabular-nums">
                          {a.score}/{a.maxScore}
                        </span>
                        <span className="text-sm text-muted-foreground tabular-nums">{pct}%</span>
                      </span>
                      <ChevronRight
                        className="size-4 shrink-0 text-muted-foreground"
                        aria-hidden="true"
                      />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}

          <section id="answers" aria-labelledby="answers-heading" className="mt-10 scroll-mt-24">
            <h2 id="answers-heading" className="mb-3 text-lg font-medium">
              Written answers
            </h2>
            {standalone.length === 0 && papers.length === 0 ? (
              <div className="rounded-xl border border-dashed p-8 text-center">
                {features.syllabus ? (
                  <>
                    <p className="text-muted-foreground">
                      Practise the descriptive test: write, compare with a model answer, score
                      yourself.
                    </p>
                    <Button asChild variant="outline" className="mt-4">
                      <Link href={`${examHref()}#descriptive`}>See the writing guides</Link>
                    </Button>
                  </>
                ) : (
                  <>
                    <p className="text-muted-foreground">
                      Answers you write in a descriptive previous paper show up here.
                    </p>
                    <Button asChild variant="outline" className="mt-4">
                      <Link href="/pyq">See previous year papers</Link>
                    </Button>
                  </>
                )}
              </div>
            ) : (
              <ul className="divide-y rounded-xl border bg-card">
                {papers.map((p) => (
                  <li key={p.id}>
                    <Link
                      href={`/descriptive/results/${p.id}`}
                      className="flex min-h-16 items-center gap-4 px-4 py-3 hover:bg-muted/50"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">
                          {p.year} descriptive paper (timed)
                        </span>
                        <span className="text-sm text-muted-foreground">
                          {p.submittedAt ? dateFmt.format(p.submittedAt) : ""}
                        </span>
                      </span>
                      <span className="text-right text-sm tabular-nums">
                        {p.score == null ? (
                          <span className="text-muted-foreground">To score</span>
                        ) : (
                          `${fmtNum(p.score)}/${fmtNum(p.maxScore ?? 0)}`
                        )}
                      </span>
                      <ChevronRight
                        className="size-4 shrink-0 text-muted-foreground"
                        aria-hidden="true"
                      />
                    </Link>
                  </li>
                ))}
                {standalone.map((w) => (
                  <li key={w.id}>
                    <Link
                      href={`/descriptive/answers/${w.id}`}
                      className="flex min-h-16 items-center gap-4 px-4 py-3 hover:bg-muted/50"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">
                          {w.typeTitle}: <InlineMd text={w.promptMd.split("\n")[0]} />
                        </span>
                        <span className="text-sm text-muted-foreground">
                          {w.submittedAt ? dateFmt.format(w.submittedAt) : ""} · {w.wordCount} words
                        </span>
                      </span>
                      <span className="text-right text-sm tabular-nums">
                        {w.selfScore == null ? (
                          <span className="text-muted-foreground">To score</span>
                        ) : (
                          `${fmtNum(w.selfScore)}/${fmtNum(w.marks)}`
                        )}
                      </span>
                      <ChevronRight
                        className="size-4 shrink-0 text-muted-foreground"
                        aria-hidden="true"
                      />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </section>

        <section aria-labelledby="purchases-heading">
          <h2 id="purchases-heading" className="mb-3 text-lg font-medium">
            Purchased bundles
          </h2>
          {purchases.length === 0 ? (
            <div className="rounded-xl border border-dashed p-6 text-center text-muted-foreground">
              Nothing purchased yet.{" "}
              <Link href="/bundles" className="font-medium text-primary hover:underline">
                See test bundles
              </Link>
            </div>
          ) : (
            <ul className="divide-y rounded-xl border bg-card">
              {purchases.map((p) => (
                <li key={p.id} className="flex items-center gap-3 px-4 py-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary-soft-foreground">
                    <Package className="size-4" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block leading-snug font-medium">{p.title}</span>
                    <span className="text-sm text-muted-foreground">
                      {dateFmt.format(p.createdAt)}
                    </span>
                  </span>
                  {p.method === "manual" ? (
                    <Badge variant="primary">Granted</Badge>
                  ) : p.method === "demo" ? (
                    <Badge variant="warning">Demo</Badge>
                  ) : (
                    <span className="text-sm font-medium tabular-nums">
                      ₹{(p.amount / 100).toFixed(0)}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {profile?.role !== "admin" && <AccountLetters isAdmin={false} />}
    </div>
  );
}
