"use server";

import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { MarkdownContent } from "@/components/content/markdown";
import { getDb, schema as s } from "@/db";
import { getUser } from "@/lib/auth";
import { isFreeQuestion } from "@/lib/free-questions";

const schema = z.object({
  questionId: z.uuid(),
  selected: z.enum(["a", "b", "c", "d"]),
});

/**
 * Reveals the answer for one practice question, only after the user has chosen an option.
 * Signed out, only the home page's free questions are answered.
 * Returns the explanation already rendered on the server (no Markdown library in the browser).
 */
export async function checkPracticeAnswer(input: { questionId: string; selected: string }) {
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "Invalid answer." };

  const user = await getUser();
  if (!user && !(await isFreeQuestion(parsed.data.questionId)))
    return { ok: false as const, error: "Please sign in to practise." };

  const [q] = await getDb()
    .select({ correct: s.questions.correctOption, explanation: s.questions.explanationMd })
    .from(s.questions)
    .innerJoin(s.topics, eq(s.topics.id, s.questions.topicId))
    .where(
      and(
        eq(s.questions.id, parsed.data.questionId),
        eq(s.questions.isVerified, true),
        eq(s.questions.isPublished, true),
        eq(s.topics.isPublished, true),
      ),
    );
  if (!q) return { ok: false as const, error: "This question is no longer available." };

  return {
    ok: true as const,
    correct: q.correct,
    isCorrect: q.correct === parsed.data.selected,
    explanation: q.explanation.trim() ? <MarkdownContent>{q.explanation}</MarkdownContent> : null,
  };
}
