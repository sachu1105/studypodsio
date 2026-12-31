import type { Metadata } from "next";
import Link from "next/link";
import { features } from "@/lib/site";
import { ScrollNav } from "@/components/scroll-nav";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { AlertTriangle, BarChart3, CheckCircle2, Circle, Clock, Hourglass, Medal, RotateCcw, Target, XCircle } from "lucide-react";
import { InlineMd } from "@/components/content/inline-md";
import { MarkdownContent } from "@/components/content/markdown";
import { AiNote } from "@/components/legal/ai-note";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { OptionButton, type OptionState } from "@/components/practice/option-button";
import { ReviewPrompt } from "@/components/feedback/review-prompt";
import { ReportQuestion } from "@/components/test/report-question";
import { ScoreTrend } from "@/components/test/score-trend";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getProfile, requireUser } from "@/lib/auth";
import { isDescriptiveAttempt } from "@/lib/descriptive";
import { getAttemptResult } from "@/lib/results";
import { shouldAskForReview } from "@/lib/review-prompt";
import { cn, fmtNum } from "@/lib/utils";

export const metadata: Metadata = { title: "Test result", robots: { index: false } };
export const dynamic = "force-dynamic";

const FILTERS = ["all", "correct", "wrong", "unanswered", "marked"] as const;
type Filter = (typeof FILTERS)[number];
const FILTER_LABELS: Record<Filter, string> = { all: "All", correct: "Correct", wrong: "Wrong", unanswered: "Unanswered", marked: "Marked" };
const LETTERS = ["a", "b", "c", "d"] as const;

function duration(totalSeconds: number) {
  const total = Math.max(0, Math.round(totalSeconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const sec = total % 60;
  if (h) return `${h} h ${m} min`;
  return m ? `${m} min ${sec} s` : `${sec} s`;
}

const dateFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

export default async function ResultPage({
  params,
  searchParams,
}: {
  params: Promise<{ attemptId: string }>;
  searchParams: Promise<{ filter?: string }>;
}) {
  const [{ attemptId }, { filter: rawFilter }] = await Promise.all([params, searchParams]);
  if (!z.uuid().safeParse(attemptId).success) notFound();
  const user = await requireUser(`/results/${attemptId}`);
  const filter: Filter = FILTERS.includes(rawFilter as Filter) ? (rawFilter as Filter) : "all";

  if (await isDescriptiveAttempt(attemptId)) redirect(`/descriptive/results/${attemptId}`);
  const result = await getAttemptResult(attemptId);
  if (!result) notFound();
  if (result.attempt.userId !== user.id) {
    const profile = await getProfile();
    if (profile?.role !== "admin") notFound();
  }
  if (!result.submitted) redirect(`/tests/${result.attempt.testId}/attempt`);
  const { attempt, review, sections, topics, time, rank, history } = result;
  // Right after a finished paper is when a rating comes most naturally. Never on someone else's result.
  const askReview = attempt.userId === user.id && (await shouldAskForReview(user.id));

  const correct = attempt.correct ?? 0;
  const wrong = attempt.wrong ?? 0;
  const unanswered = attempt.unanswered ?? 0;
  const attempted = correct + wrong;
  const accuracy = attempted ? Math.round((correct / attempted) * 100) : 0;
  const score = attempt.score ?? 0;
  const maxScore = attempt.maxScore ?? 0;
  const pct = maxScore ? Math.max(0, Math.round((score / maxScore) * 100)) : 0;
  const elapsed = (attempt.submittedAt.getTime() - attempt.startedAt.getTime()) / 1000;
  const counts: Record<Filter, number> = {
    all: review.length,
    correct,
    wrong,
    unanswered,
    marked: review.filter((r) => r.marked).length,
  };
  const shown = filter === "all" ? review : filter === "marked" ? review.filter((r) => r.marked) : review.filter((r) => r.status === filter);
  const slowest = [...review].filter((r) => r.seconds >= time.slowAfter).sort((a, b) => b.seconds - a.seconds).slice(0, 5);
  const weak = topics.filter((t) => t.correct < t.total);
  const href = (f: Filter) => (f === "all" ? `/results/${attempt.id}` : `/results/${attempt.id}?filter=${f}`);

  return (
    <div className="container-page py-6 sm:py-10">
      <Breadcrumbs
        items={[
          { label: "Previous year papers", href: "/pyq" },
          { label: attempt.title, href: `/tests/${attempt.testId}` },
          { label: "Result" },
        ]}
      />

      <section className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[1fr_1.4fr]" aria-label="Score summary">
        <div className="rounded-2xl border bg-card p-6">
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            Your score {attempt.mode === "practice" && <Badge variant="primary">Practice</Badge>}
          </p>
          <p className="mt-1 text-5xl font-semibold tracking-tight tabular-nums">
            {fmtNum(score)}
            <span className="text-2xl text-muted-foreground"> / {fmtNum(maxScore)}</span>
          </p>
          <div
            className="mt-4 h-2.5 overflow-hidden rounded-full bg-muted"
            role="progressbar"
            aria-valuenow={pct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Score percentage"
          >
            <div className="h-full rounded-full bg-ink" style={{ width: `${pct}%` }} />
          </div>
          <p className="mt-2 text-sm text-muted-foreground">
            {pct}%{attempt.negativeMark > 0 ? ` · includes −${fmtNum(attempt.negativeMark)} per wrong answer` : ""}
          </p>
          {rank && (
            <p className="mt-3 flex items-center gap-2 text-sm">
              <Medal className="size-4 text-review" aria-hidden="true" />
              Rank <strong className="tabular-nums">{rank.position}</strong> of {rank.of}
              <span className="text-muted-foreground">· better than {rank.percentile}% of attempts</span>
            </p>
          )}
          <div className="mt-6 flex flex-wrap gap-2">
            <Button asChild variant="outline" size="sm">
              <Link href={`/tests/${attempt.testId}`}>
                <RotateCcw /> Retake
              </Link>
            </Button>
            {attempt.pyqPaperId && (
              <Button asChild variant="ghost" size="sm">
                <Link href={`/pyq/${attempt.pyqPaperId}/analysis`}>
                  <BarChart3 /> Paper analysis
                </Link>
              </Button>
            )}
          </div>
        </div>

        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {[
            { label: "Correct", value: correct, icon: CheckCircle2, cls: "bg-success-soft text-success-soft-foreground" },
            { label: "Wrong", value: wrong, icon: XCircle, cls: "bg-danger-soft text-danger-soft-foreground" },
            { label: "Skipped", value: unanswered, icon: Circle, cls: "bg-muted text-foreground" },
            { label: "Accuracy", value: `${accuracy}%`, icon: Target, cls: "border bg-card text-foreground" },
            { label: "Attempted", value: `${attempted}/${review.length}`, icon: CheckCircle2, cls: "border bg-card text-foreground" },
            { label: "Time taken", value: duration(elapsed), icon: Clock, cls: "border bg-card text-foreground" },
          ].map(({ label, value, icon: Icon, cls }) => (
            <div key={label} className={cn("rounded-2xl p-4", cls)}>
              <dt className="flex items-center gap-1.5 text-sm opacity-90">
                <Icon className="size-4" aria-hidden="true" /> {label}
              </dt>
              <dd className="mt-1 text-2xl font-semibold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      </section>

      {askReview && <ReviewPrompt className="mt-4" />}

      <div className="mt-10 grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-2">
        {sections.length > 1 && (
          <section aria-labelledby="sec-heading">
            <h2 id="sec-heading" className="mb-3 text-lg font-medium">By section</h2>
            <div className="overflow-x-auto rounded-xl border bg-card">
              <table className="w-full text-sm">
                <caption className="sr-only">Score per section</caption>
                <thead className="text-left text-xs text-muted-foreground">
                  <tr>
                    <th scope="col" className="border-b px-3 py-2 font-medium">Section</th>
                    <th scope="col" className="border-b px-3 py-2 text-right font-medium">Correct</th>
                    <th scope="col" className="border-b px-3 py-2 text-right font-medium">Wrong</th>
                    <th scope="col" className="border-b px-3 py-2 text-right font-medium">Skipped</th>
                    <th scope="col" className="border-b px-3 py-2 text-right font-medium">Score</th>
                  </tr>
                </thead>
                <tbody>
                  {sections.map((s) => (
                    <tr key={s.id}>
                      <th scope="row" className="border-b px-3 py-2 text-left font-medium">{s.name}</th>
                      <td className="border-b px-3 py-2 text-right tabular-nums">{s.correct}</td>
                      <td className="border-b px-3 py-2 text-right tabular-nums">{s.wrong}</td>
                      <td className="border-b px-3 py-2 text-right tabular-nums">{s.total - s.correct - s.wrong}</td>
                      <td className="border-b px-3 py-2 text-right font-semibold tabular-nums">
                        {fmtNum(s.score)}
                        <span className="font-normal text-muted-foreground">/{fmtNum(s.total * attempt.marks)}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        <section aria-labelledby="topic-heading">
          <h2 id="topic-heading" className="mb-3 text-lg font-medium">Topics, weakest first</h2>
          {weak.length === 0 ? (
            <p className="rounded-xl bg-success-soft p-4 text-sm text-success-soft-foreground">Every topic fully correct. Well done!</p>
          ) : (
            <ul className="divide-y rounded-xl border bg-card">
              {weak.slice(0, 8).map((t) => (
                <li key={t.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2.5 sm:px-4">
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">{t.title}</span>
                    <span className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
                      <span className="block h-1.5 w-24 overflow-hidden rounded-full bg-muted" aria-hidden="true">
                        <span className="block h-full rounded-full bg-primary" style={{ width: `${Math.round(t.accuracy * 100)}%` }} />
                      </span>
                      {t.correct}/{t.total} correct
                    </span>
                  </span>
                  {features.syllabus && t.published && (
                    <Button asChild size="sm" variant="soft">
                      <Link href={`/exams/${attempt.examSlug}/${t.slug}#practice`}>Practise this topic</Link>
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-labelledby="time-heading">
          <h2 id="time-heading" className="mb-3 text-lg font-medium">Time per question</h2>
          <div className="rounded-xl border bg-card p-4 text-sm">
            <p>
              Typical question: <strong className="tabular-nums">{duration(time.median)}</strong>
              {time.count > 1 && (
                <span className="text-muted-foreground"> · average {duration(time.total / time.count)}</span>
              )}
            </p>
            {slowest.length > 0 ? (
              <>
                <p className="mt-3 font-medium">Slowest (over {duration(time.slowAfter)})</p>
                <ul className="mt-1 space-y-1">
                  {slowest.map((r) => (
                    <li key={r.id} className="flex items-center gap-3">
                      <a href={`#q-${r.number}`} className="w-10 shrink-0 font-semibold text-primary hover:underline">
                        Q{r.number}
                      </a>
                      <span className="min-w-0 flex-1 truncate text-muted-foreground">{r.text}</span>
                      <span className="shrink-0 tabular-nums">{duration(r.seconds)}</span>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="mt-2 text-muted-foreground">No question took unusually long.</p>
            )}
          </div>
        </section>

        {history.length > 1 && (
          <section aria-labelledby="hist-heading">
            <h2 id="hist-heading" className="mb-3 text-lg font-medium">Your attempts</h2>
            <div className="rounded-xl border bg-card p-4">
              <ScoreTrend points={history.map((h) => ({ score: h.score ?? 0, max: h.maxScore ?? 0 }))} />
              <ol className="mt-3 divide-y text-sm">
                {[...history].reverse().map((h, i) => (
                  <li key={h.id} className="flex items-center gap-3 py-1.5">
                    <span className="w-6 text-muted-foreground tabular-nums">#{history.length - i}</span>
                    {h.id === attempt.id ? (
                      <span className="flex-1">{dateFmt.format(h.submittedAt)} (this one)</span>
                    ) : (
                      <Link href={`/results/${h.id}`} className="flex-1 hover:text-primary hover:underline">
                        {dateFmt.format(h.submittedAt)}
                      </Link>
                    )}
                    {h.mode === "practice" && <Badge>Practice</Badge>}
                    <span className="font-semibold tabular-nums">
                      {fmtNum(h.score ?? 0)}/{fmtNum(h.maxScore ?? 0)}
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          </section>
        )}
      </div>

      <section aria-labelledby="review-heading" className="mt-10">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 id="review-heading" className="text-xl font-medium tracking-tight">Answer review</h2>
          <ScrollNav aria-label="Filter questions" className="relative flex max-w-full gap-1 overflow-x-auto rounded-lg border bg-muted p-0.5">
            {FILTERS.map((f) => (
              <Link
                key={f}
                href={href(f)}
                scroll={false}
                aria-current={filter === f ? "page" : undefined}
                className={cn(
                  "inline-flex h-9 items-center gap-1.5 rounded-md px-3 text-sm font-medium whitespace-nowrap",
                  filter === f ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {FILTER_LABELS[f]} <span className="tabular-nums">{counts[f]}</span>
              </Link>
            ))}
          </ScrollNav>
        </div>
        <AiNote about="answers" className="mt-3" />

        {shown.length === 0 ? (
          <p className="mt-6 rounded-xl border border-dashed p-8 text-center text-muted-foreground">
            {filter === "wrong" ? "No wrong answers. Well done!" : "Nothing to show here."}
          </p>
        ) : (
          <ol className="mt-5 space-y-4">
            {shown.map((r) => (
              <li key={r.id} id={`q-${r.number}`} className="scroll-mt-24 rounded-2xl border bg-card p-4 text-base sm:p-6">
                <div className="mb-3 flex flex-wrap items-center gap-2">
                  <span className="text-sm font-medium text-muted-foreground">Question {r.number}</span>
                  <span className="text-xs text-muted-foreground">· {r.topic.title}</span>
                  <span className="ml-auto flex flex-wrap gap-1.5">
                    {r.marked && <Badge variant="review">Marked</Badge>}
                    {r.seconds >= time.slowAfter && (
                      <Badge variant="warning">
                        <Hourglass /> {duration(r.seconds)}
                      </Badge>
                    )}
                    <Badge variant={r.status === "correct" ? "success" : r.status === "wrong" ? "danger" : "neutral"}>
                      {r.status === "correct" ? "Correct" : r.status === "wrong" ? "Wrong" : "Not answered"}
                    </Badge>
                  </span>
                </div>
                {r.isOutdated && r.pyqYear && (
                  <p className="mb-3 flex items-start gap-2 rounded-lg bg-warning-soft px-3 py-2 text-sm text-warning-soft-foreground">
                    <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                    Current affairs from {r.pyqYear}: the answer may have changed.
                  </p>
                )}
                <p className="mb-4 text-[1.0625rem] leading-relaxed font-medium">
                  <InlineMd text={r.text} />
                </p>
                <div className="grid grid-cols-[minmax(0,1fr)] gap-2">
                  {r.optionOrder.map((k, i) => {
                    const state: OptionState = k === r.correct ? "correct" : k === r.selected ? "wrong" : "dimmed";
                    return <OptionButton key={k} letter={LETTERS[i]} text={r.options[k]} state={state} disabled />;
                  })}
                </div>
                <p className="mt-3 text-sm text-muted-foreground">
                  Your answer: <strong className="text-foreground">{r.selected ? LETTERS[r.optionOrder.indexOf(r.selected)].toUpperCase() : "–"}</strong>
                  {" · "}Correct answer: <strong className="text-foreground">{LETTERS[r.optionOrder.indexOf(r.correct)].toUpperCase()}</strong>
                  {r.seconds > 0 && r.seconds < time.slowAfter && <> · {duration(r.seconds)}</>}
                </p>
                {r.explanation.trim() && (
                  <div className="mt-4 rounded-xl bg-subtle p-4 text-[0.9375rem]">
                    <p className="mb-1 text-sm font-semibold">Explanation</p>
                    <MarkdownContent>{r.explanation}</MarkdownContent>
                  </div>
                )}
                <ReportQuestion questionId={r.id} attemptId={attempt.id} className="mt-4" />
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
