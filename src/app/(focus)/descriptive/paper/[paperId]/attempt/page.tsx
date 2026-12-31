import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { MarkdownContent } from "@/components/content/markdown";
import { PaperRunner } from "@/components/descriptive/paper-runner";
import { requireUser } from "@/lib/auth";
import { getPaperBoxes, getPaperTest, paperQuestionsForRun } from "@/lib/descriptive";
import { getPyqPaper } from "@/lib/pyq";
import { finaliseExpiredAttempts } from "@/lib/tests";

export const metadata: Metadata = { title: "Paper in progress", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function DescriptivePaperAttempt({ params }: { params: Promise<{ paperId: string }> }) {
  const { paperId } = await params;
  if (!z.uuid().safeParse(paperId).success) notFound();
  const intro = `/descriptive/paper/${paperId}`;
  const user = await requireUser(intro);
  await finaliseExpiredAttempts(user.id);

  const [paper, run] = await Promise.all([getPyqPaper(paperId), getPaperTest(paperId, user.id)]);
  if (!paper || paper.type !== "descriptive") notFound();
  if (!run?.open) redirect(intro);

  const [questions, boxes] = await Promise.all([paperQuestionsForRun(paperId), getPaperBoxes(run.open.id)]);
  if (!questions.length) redirect(intro);

  return (
    <PaperRunner
      attemptId={run.open.id}
      exitHref={intro}
      title={`${paper.year} descriptive paper`}
      expiresAt={run.open.expiresAt.toISOString()}
      serverNow={new Date().toISOString()}
      initial={Object.fromEntries(questions.map((q) => [q.id, boxes.get(q.id)?.answerText ?? ""]))}
      questions={questions.map((q, i) => ({
        id: q.id,
        no: q.no ?? i + 1,
        marks: q.marks,
        wordLimit: q.wordLimit,
        typeTitle: q.typeTitle,
        prompt: <MarkdownContent>{q.promptMd}</MarkdownContent>,
        instructions: q.instructionsMd.trim() ? <MarkdownContent>{q.instructionsMd}</MarkdownContent> : null,
        passage: q.passageMd.trim() ? <MarkdownContent>{q.passageMd}</MarkdownContent> : null,
      }))}
    />
  );
}
