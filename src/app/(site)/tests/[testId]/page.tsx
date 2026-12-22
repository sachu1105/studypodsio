import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, count, eq, isNotNull, isNull } from "drizzle-orm";
import { z } from "zod";
import { ArrowRight, BookOpenCheck, Clock, Flag, Lock, Save, Send, Trophy } from "lucide-react";
import { MarkdownContent } from "@/components/content/markdown";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { StartTestForm } from "@/components/test/start-test-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getDb, schema as s } from "@/db";
import { requireUser } from "@/lib/auth";
import { finaliseExpiredAttempts, getTestForUser, getTestSections } from "@/lib/tests";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Previous year paper", robots: { index: false } };
export const dynamic = "force-dynamic";

const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/0$/, ""));

/** Time left and answers saved on an unfinished attempt, for the "Resume" card. */
async function openAttemptSummary(attemptId: string) {
  const db = getDb();
  const [[attempt], [answered]] = await Promise.all([
    db
      .select({ expiresAt: s.attempts.expiresAt })
      .from(s.attempts)
      .where(and(eq(s.attempts.id, attemptId), isNull(s.attempts.submittedAt))),
    db
      .select({ n: count() })
      .from(s.attemptAnswers)
      .where(and(eq(s.attemptAnswers.attemptId, attemptId), isNotNull(s.attemptAnswers.selectedOption))),
  ]);
  if (!attempt) return null;
  const minutesLeft = Math.max(0, Math.ceil((attempt.expiresAt.getTime() - Date.now()) / 60_000));
  return { minutesLeft, answered: answered?.n ?? 0 };
}

const steps = [
  {
    icon: Save,
    title: "Answers save as you go",
    body: "Every tap is saved. If your connection drops, keep going: we retry in the background.",
  },
  {
    icon: Flag,
    title: "Move freely, mark for review",
    body: "Jump to any question from the palette and flag the ones you want to revisit.",
    legend: true,
  },
  {
    icon: Send,
    title: "Submit, or let the timer do it",
    body: "Submit whenever you're ready. When time runs out, the test submits itself.",
  },
  {
    icon: BookOpenCheck,
    title: "Review every answer",
    body: "See your score, the correct options and an explanation for each question.",
  },
];

export default async function TestIntroPage({ params }: { params: Promise<{ testId: string }> }) {
  const { testId } = await params;
  if (!z.uuid().safeParse(testId).success) notFound();
  const user = await requireUser(`/tests/${testId}`);
  await finaliseExpiredAttempts(user.id);
  const test = await getTestForUser(user.id, testId);
  // Only previous year papers are taken as full tests now; old mock-test links end here.
  if (!test || !test.pyqPaperId) notFound();

  const [resume, sections] = await Promise.all([
    test.openAttemptId ? openAttemptSummary(test.openAttemptId) : null,
    getTestSections(test.id, test.sectioned),
  ]);

  const stats = [
    { value: String(test.questionCount), label: "questions" },
    { value: String(test.durationMinutes), label: test.answerReveal === "per_question" ? "minutes (guide)" : "minutes" },
    { value: fmt(test.questionCount * test.marksPerQuestion), label: `marks (+${fmt(test.marksPerQuestion)} each)` },
    {
      value: test.negativeMark > 0 ? `−${fmt(test.negativeMark)}` : "0",
      label: test.negativeMark > 0 ? "per wrong answer" : "negative marking",
    },
  ];

  return (
    <>
      <div className="border-b bg-subtle">
        <div className="container-page py-8 sm:py-12">
          <Breadcrumbs
            items={[
              { label: "Previous year papers", href: "/pyq" },
              { label: test.title },
            ]}
          />
          <div className="mt-5 flex flex-wrap items-center gap-2">
            {test.pyqYear && <Badge variant="primary">Previous year paper · {test.pyqYear}</Badge>}
            {test.isOwned ? (
              <Badge>Your test</Badge>
            ) : test.isFree ? (
              <Badge variant="success">Free</Badge>
            ) : (
              <Badge variant="primary">{test.bundle?.title ?? "Paid"}</Badge>
            )}
            {resume && <Badge variant="review">In progress</Badge>}
            {test.attemptsCount > 0 && (
              <Badge variant="neutral">
                {test.attemptsCount} {test.attemptsCount === 1 ? "attempt" : "attempts"}
              </Badge>
            )}
          </div>
          <h1 className="mt-3 text-3xl font-semibold tracking-[-0.03em] text-balance sm:text-[2.75rem] sm:leading-[1.1]">
            {test.title}
          </h1>
          {test.description && (
            <p className="mt-3 max-w-2xl text-lg text-pretty text-muted-foreground">{test.description}</p>
          )}
        </div>
      </div>

      <div className="container-page grid grid-cols-[minmax(0,1fr)] gap-8 py-8 sm:py-10 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-10">
        <div className="min-w-0 space-y-10">
          <section aria-labelledby="format-heading">
            <h2 id="format-heading" className="text-xl font-semibold tracking-[-0.02em]">
              Test format
            </h2>
            <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {stats.map((st) => (
                <div key={st.label} className="flex flex-col rounded-2xl border bg-card p-4 sm:p-5">
                  <dt className="text-sm text-muted-foreground">{st.label}</dt>
                  <dd className="order-first font-display text-3xl font-semibold tracking-[-0.02em] tabular-nums">
                    {st.value}
                  </dd>
                </div>
              ))}
            </dl>
          </section>

          {sections.length > 1 && (
            <section aria-labelledby="sections-heading">
              <h2 id="sections-heading" className="text-xl font-semibold tracking-[-0.02em]">
                Sections
              </h2>
              <div className="mt-4 overflow-hidden rounded-2xl border bg-card">
                <table className="w-full text-sm">
                  <caption className="sr-only">Questions and marks per section</caption>
                  <thead className="bg-subtle text-left text-xs text-muted-foreground">
                    <tr>
                      <th scope="col" className="px-4 py-2 font-medium">Section</th>
                      <th scope="col" className="px-4 py-2 text-right font-medium">Questions</th>
                      <th scope="col" className="px-4 py-2 text-right font-medium">Marks</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {sections.map((sec) => (
                      <tr key={sec.id}>
                        <th scope="row" className="px-4 py-2.5 text-left font-medium">{sec.name}</th>
                        <td className="px-4 py-2.5 text-right tabular-nums">{sec.count}</td>
                        <td className="px-4 py-2.5 text-right tabular-nums">{fmt(sec.count * test.marksPerQuestion)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {test.instructionsMd.trim() && (
            <section aria-labelledby="instr-heading">
              <h2 id="instr-heading" className="text-xl font-semibold tracking-[-0.02em]">
                Instructions
              </h2>
              <div className="mt-3 rounded-2xl border bg-card p-5">
                <MarkdownContent>{test.instructionsMd}</MarkdownContent>
              </div>
            </section>
          )}

          <section aria-labelledby="how-heading">
            <h2 id="how-heading" className="text-xl font-semibold tracking-[-0.02em]">
              How it works
            </h2>
            <ol className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2">
              {steps.map(({ icon: Icon, title, body, legend }, i) => (
                <li key={title} className="flex gap-4 rounded-2xl border bg-card p-5">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary-soft-foreground">
                    <Icon className="size-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="font-semibold">
                      <span className="sr-only">Step {i + 1}: </span>
                      {title}
                    </h3>
                    <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{body}</p>
                    {legend && (
                      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
                        <li className="flex items-center gap-1.5">
                          <span className="size-3.5 rounded border border-success bg-success" aria-hidden="true" />
                          Answered
                        </li>
                        <li className="flex items-center gap-1.5">
                          <span className="size-3.5 rounded border border-review bg-review-soft" aria-hidden="true" />
                          For review
                        </li>
                        <li className="flex items-center gap-1.5">
                          <span className="size-3.5 rounded border bg-card" aria-hidden="true" />
                          Not answered
                        </li>
                      </ul>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          </section>
        </div>

        <aside className="order-first lg:order-none lg:sticky lg:top-24 lg:self-start">
          <div className="rounded-2xl border bg-card p-6">
            {!test.hasAccess ? (
              <>
                <span className="grid size-11 place-items-center rounded-xl bg-muted text-muted-foreground">
                  <Lock className="size-5" aria-hidden="true" />
                </span>
                <p className="mt-4 text-lg font-semibold">Part of a test bundle</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {test.bundle
                    ? `Unlock ${test.bundle.title} for unlimited attempts, answers and explanations.`
                    : "This test is not available right now."}
                </p>
                {test.bundle && (
                  <Button asChild size="lg" className="mt-5 w-full">
                    <Link href={`/bundles/${test.bundle.id}`}>
                      Unlock for ₹{test.bundle.priceInr} <ArrowRight />
                    </Link>
                  </Button>
                )}
              </>
            ) : test.questionCount === 0 ? (
              <p className="text-muted-foreground">This test has no questions yet. Check back soon.</p>
            ) : (
              <>
                {resume ? (
                  <>
                    <p className="text-lg font-semibold">Pick up where you left off</p>
                    <div className="mt-4 grid grid-cols-2 gap-3">
                      <div className="rounded-xl bg-subtle p-3">
                        <p className="font-display text-2xl font-semibold tabular-nums">{resume.minutesLeft}</p>
                        <p className="text-xs text-muted-foreground">
                          {resume.minutesLeft === 1 ? "minute" : "minutes"} left
                        </p>
                      </div>
                      <div className="rounded-xl bg-subtle p-3">
                        <p className="font-display text-2xl font-semibold tabular-nums">
                          {resume.answered}
                          <span className="text-base text-muted-foreground">/{test.questionCount}</span>
                        </p>
                        <p className="text-xs text-muted-foreground">answered</p>
                      </div>
                    </div>
                    <p className="mt-3 text-sm text-muted-foreground">The timer kept running while you were away.</p>
                  </>
                ) : (
                  <>
                    <p className="text-lg font-semibold">Ready when you are</p>
                    <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
                      <Clock className="size-4" aria-hidden="true" />
                      Set aside {test.durationMinutes} quiet minutes. The timer starts when you begin.
                    </p>
                  </>
                )}
                <StartTestForm
                  testId={test.id}
                  resume={Boolean(resume)}
                  answerReveal={test.answerReveal}
                  negativeMark={test.negativeMark}
                />
              </>
            )}

            {test.best && (
              <div
                className={cn(
                  "mt-5 flex items-center gap-3 border-t pt-5 text-sm",
                  !test.hasAccess && "mt-6",
                )}
              >
                <Trophy className="size-4 shrink-0 text-review" aria-hidden="true" />
                <span className="text-muted-foreground">Your best</span>
                <span className="ml-auto font-semibold tabular-nums">
                  {fmt(test.best.score)} / {fmt(test.best.maxScore)}
                </span>
              </div>
            )}
          </div>
        </aside>
      </div>
    </>
  );
}
