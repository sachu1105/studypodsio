import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowRight, Clock, PenLine } from "lucide-react";
import { z } from "zod";
import { MarkdownContent } from "@/components/content/markdown";
import { AnswerCompare } from "@/components/descriptive/answer-compare";
import { SelfScore } from "@/components/descriptive/self-score";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/auth";
import { getQuestionForReview, getSubmittedAnswer } from "@/lib/descriptive";
import { fmtNum } from "@/lib/utils";
import { examHref, features } from "@/lib/site";

export const metadata: Metadata = { title: "Your answer", robots: { index: false } };
export const dynamic = "force-dynamic";

const dateFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" });

function minutes(sec: number) {
  if (sec < 60) return `${sec} s`;
  return `${Math.round(sec / 60)} min`;
}

export default async function AnswerReviewPage({ params }: { params: Promise<{ answerId: string }> }) {
  const { answerId } = await params;
  if (!z.uuid().safeParse(answerId).success) notFound();
  const user = await requireUser(`/descriptive/answers/${answerId}`);
  const answer = await getSubmittedAnswer(answerId, user.id);
  if (!answer) notFound();
  if (answer.testAttemptId) redirect(`/descriptive/results/${answer.testAttemptId}#q-${answer.descriptiveQuestionId}`);
  const q = await getQuestionForReview(answer.descriptiveQuestionId);
  if (!q) notFound();

  return (
    <div className="container-page py-8 sm:py-10">
      <Breadcrumbs
        items={
          features.studyNotes
            ? [
                { label: "Syllabus", href: examHref() },
                { label: q.typeTitle, href: `${examHref()}/${q.typeSlug}` },
                { label: "Your answer" },
              ]
            : [{ label: "My account", href: "/account" }, { label: "Your answer" }]
        }
      />
      <div className="mt-4 rounded-2xl border bg-card p-4 sm:p-6">
        <MarkdownContent className="text-[1.0625rem] leading-relaxed">{q.promptMd}</MarkdownContent>
        <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
          <span>{fmtNum(q.marks)} marks</span>
          {answer.submittedAt && <span>Submitted {dateFmt.format(answer.submittedAt)}</span>}
          {answer.timeSpentSeconds > 0 && (
            <span className="inline-flex items-center gap-1">
              <Clock className="size-3.5" aria-hidden="true" /> {minutes(answer.timeSpentSeconds)} writing
            </span>
          )}
        </p>
      </div>

      <div className="mt-6">
        <AnswerCompare
          answer={answer.answerText}
          words={answer.wordCount}
          wordLimit={q.wordLimit}
          modelAnswerMd={q.modelAnswerMd}
          passageMd={q.passageMd}
        />
      </div>

      <div className="mt-6 rounded-2xl border bg-card p-4 sm:p-6">
        <SelfScore
          answerId={answer.id}
          rubric={q.rubric}
          maxMarks={q.marks}
          initialChecks={answer.rubricChecks}
          initialScore={answer.selfScore}
        />
      </div>

      <div className="mt-8 flex flex-wrap gap-3">
        {q.isPublished && (
          <Button asChild>
            <Link href={`/descriptive/write/${q.id}`}>
              <PenLine /> Write it again
            </Link>
          </Button>
        )}
        {features.studyNotes && (
          <Button asChild variant="outline">
            <Link href={`${examHref()}/${q.typeSlug}`}>
              More {q.typeTitle.toLowerCase()} questions <ArrowRight />
            </Link>
          </Button>
        )}
      </div>
    </div>
  );
}
