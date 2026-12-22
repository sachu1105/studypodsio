import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Lock } from "lucide-react";
import { z } from "zod";
import { MarkdownContent } from "@/components/content/markdown";
import { AnswerEditor } from "@/components/descriptive/answer-editor";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/auth";
import { canWrite, getAnswerHistory, getDescriptiveQuestion, getDraft } from "@/lib/descriptive";
import { fmtNum } from "@/lib/utils";
import { examHref, features } from "@/lib/site";

export const metadata: Metadata = { title: "Write your answer", robots: { index: false } };
export const dynamic = "force-dynamic";

const dateFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

export default async function WritePage({ params }: { params: Promise<{ questionId: string }> }) {
  const { questionId } = await params;
  if (!z.uuid().safeParse(questionId).success) notFound();
  const user = await requireUser(`/descriptive/write/${questionId}`);
  const q = await getDescriptiveQuestion(questionId);
  if (!q) notFound();
  const backHref = features.studyNotes ? `${examHref()}/${q.type.slug}` : "/pyq";

  if (!(await canWrite(q, user.id))) {
    return (
      <main id="main" className="flex min-h-dvh items-center justify-center bg-subtle p-4">
        <div className="max-w-md rounded-2xl border bg-card p-6 text-center">
          <Lock className="mx-auto size-8 text-muted-foreground" aria-hidden="true" />
          <h1 className="mt-3 text-lg font-medium">This question is in a premium paper</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            It is part of {q.paper?.bundle?.title ?? "a test bundle"}. Unlock the bundle to write answers and see model answers.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            {q.paper?.bundle && (
              <Button asChild>
                <Link href={`/bundles/${q.paper.bundle.id}`}>See the bundle</Link>
              </Button>
            )}
            <Button asChild variant="outline">
              <Link href={backHref}>Back</Link>
            </Button>
          </div>
        </div>
      </main>
    );
  }

  const [draft, history] = await Promise.all([getDraft(user.id, q.id), getAnswerHistory(user.id, q.id)]);

  const footer = history.length ? (
    <section aria-labelledby="history-heading">
      <h2 id="history-heading" className="text-sm font-medium">
        Your earlier answers
      </h2>
      <ul className="mt-2 divide-y rounded-xl border bg-card text-sm">
        {history.map((h) => (
          <li key={h.id}>
            <Link
              href={h.testAttemptId ? `/descriptive/results/${h.testAttemptId}#q-${q.id}` : `/descriptive/answers/${h.id}`}
              className="flex items-center justify-between gap-3 px-3 py-2.5 hover:bg-muted/60"
            >
              <span>{h.submittedAt ? dateFmt.format(h.submittedAt) : ""}</span>
              <span className="text-muted-foreground tabular-nums">
                {h.wordCount} words · {h.selfScore == null ? "not scored" : `${fmtNum(h.selfScore)} / ${fmtNum(q.marks)}`}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  ) : null;

  return (
    <AnswerEditor
      question={{ id: q.id, marks: q.marks, wordLimit: q.wordLimit, suggestedMinutes: q.suggestedMinutes, typeTitle: q.type.title }}
      prompt={<MarkdownContent>{q.promptMd}</MarkdownContent>}
      instructions={q.instructionsMd.trim() ? <MarkdownContent>{q.instructionsMd}</MarkdownContent> : null}
      passage={q.passageMd.trim() ? <MarkdownContent>{q.passageMd}</MarkdownContent> : null}
      draft={draft ? { text: draft.answerText, updatedAt: draft.updatedAt.toISOString() } : null}
      backHref={backHref}
      footer={footer}
    />
  );
}
