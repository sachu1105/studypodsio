import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { RotateCcw } from "lucide-react";
import { z } from "zod";
import { MarkdownContent } from "@/components/content/markdown";
import { AnswerCompare } from "@/components/descriptive/answer-compare";
import { SelfScore } from "@/components/descriptive/self-score";
import { ReviewPrompt } from "@/components/feedback/review-prompt";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/auth";
import { getPaperAttempt, getPaperBoxes, paperQuestionsForRun } from "@/lib/descriptive";
import { getPaperModelAnswers } from "@/lib/pyq";
import { shouldAskForReview } from "@/lib/review-prompt";
import { fmtNum } from "@/lib/utils";
import { examHref, features } from "@/lib/site";

export const metadata: Metadata = { title: "Paper review", robots: { index: false } };
export const dynamic = "force-dynamic";

function duration(ms: number) {
  const m = Math.round(ms / 60_000);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
}

export default async function DescriptivePaperResult({ params }: { params: Promise<{ attemptId: string }> }) {
  const { attemptId } = await params;
  if (!z.uuid().safeParse(attemptId).success) notFound();
  const user = await requireUser(`/descriptive/results/${attemptId}`);
  const att = await getPaperAttempt(attemptId, user.id);
  if (!att) notFound();
  if (!att.submittedAt) redirect(`/descriptive/paper/${att.paperId}/attempt`);

  const [questions, keys, boxes, askReview] = await Promise.all([
    paperQuestionsForRun(att.paperId),
    getPaperModelAnswers(att.paperId),
    getPaperBoxes(att.id),
    shouldAskForReview(user.id),
  ]);
  const written = questions.filter((q) => (boxes.get(q.id)?.wordCount ?? 0) > 0);
  const scored = written.filter((q) => boxes.get(q.id)?.selfScore != null);
  const max = att.maxScore ?? questions.reduce((a, q) => a + q.marks, 0);

  return (
    <div className="container-page py-8 sm:py-10">
      <Breadcrumbs
        items={[
          { label: "Previous year papers", href: "/pyq" },
          { label: `${att.paperYear} paper`, href: `/descriptive/paper/${att.paperId}` },
          { label: "Review" },
        ]}
      />
      <div className="mt-4 rounded-2xl border bg-card p-5 sm:p-6">
        <p className="text-sm text-muted-foreground">Your self-score</p>
        <p className="mt-1 text-4xl font-semibold tracking-tight tabular-nums">
          {att.score == null ? "–" : fmtNum(att.score)} <span className="text-xl font-medium text-muted-foreground">/ {fmtNum(max)}</span>
        </p>
        <p className="mt-2 text-sm text-muted-foreground">
          {written.length} of {questions.length} answered · {scored.length} of {written.length} scored · {duration(att.submittedAt.getTime() - att.startedAt.getTime())}
        </p>
        {scored.length < written.length && (
          <p className="mt-3 rounded-xl bg-primary-soft p-3 text-sm text-primary-soft-foreground">
            Score each answer below against its marking points to see your total.
          </p>
        )}
        <div className="mt-4 flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href={`/descriptive/paper/${att.paperId}`}>
              <RotateCcw /> Attempt again
            </Link>
          </Button>
        </div>
        {questions.length > 1 && (
          <nav aria-label="Questions" className="mt-4 flex flex-wrap gap-2">
            {questions.map((q, i) => {
              const b = boxes.get(q.id);
              return (
                <a key={q.id} href={`#q-${q.id}`} className="rounded-full border px-3 py-1.5 text-sm hover:bg-muted">
                  Q{q.no ?? i + 1}{" "}
                  <span className="text-muted-foreground tabular-nums">
                    {b?.selfScore != null ? `${fmtNum(b.selfScore)}/${fmtNum(q.marks)}` : (b?.wordCount ?? 0) > 0 ? "to score" : "blank"}
                  </span>
                </a>
              );
            })}
          </nav>
        )}
      </div>

      {askReview && <ReviewPrompt className="mt-4" />}

      <ol className="mt-8 space-y-10">
        {questions.map((q, i) => {
          const b = boxes.get(q.id);
          const key = keys.get(q.id);
          const answered = (b?.wordCount ?? 0) > 0;
          return (
            <li key={q.id} id={`q-${q.id}`} className="scroll-mt-24">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="font-semibold">Question {q.no ?? i + 1}</span>
                {features.syllabus ? (
                  <Link href={`${examHref()}/${q.typeSlug}`} className="text-muted-foreground hover:text-primary hover:underline">
                    {q.typeTitle}
                  </Link>
                ) : (
                  <span className="text-muted-foreground">{q.typeTitle}</span>
                )}
                <Badge>{fmtNum(q.marks)} marks</Badge>
                {!answered && <Badge variant="neutral">Not answered</Badge>}
              </div>
              <MarkdownContent className="mt-2 leading-relaxed">{q.promptMd}</MarkdownContent>
              <div className="mt-4">
                <AnswerCompare
                  answer={b?.answerText ?? ""}
                  words={b?.wordCount ?? 0}
                  wordLimit={q.wordLimit}
                  modelAnswerMd={key?.modelAnswerMd ?? ""}
                  passageMd={q.passageMd}
                />
              </div>
              {answered && b && (
                <div className="mt-4 rounded-2xl border bg-card p-4 sm:p-5">
                  <SelfScore
                    answerId={b.id}
                    rubric={key?.rubric ?? []}
                    maxMarks={q.marks}
                    initialChecks={b.rubricChecks}
                    initialScore={b.selfScore}
                  />
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
