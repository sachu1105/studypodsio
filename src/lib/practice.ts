import "server-only";

import { and, asc, desc, eq, sql } from "drizzle-orm";
import { getDb, schema as s } from "@/db";

export type ClientQuestion = {
  id: string;
  text: string;
  options: { key: "a" | "b" | "c" | "d"; text: string }[];
  source: "manual" | "ai" | "pyq";
  pyqYear: number | null;
};

/**
 * A topic's practice questions, WITHOUT answers or explanations (safe to send to the browser).
 * With `limit` it is the topic's quick check: important questions first, the rest at random.
 */
export async function getPracticeQuestions(topicId: string, limit?: number): Promise<ClientQuestion[]> {
  const rows = await getDb()
    .select({
      id: s.questions.id,
      text: s.questions.questionText,
      a: s.questions.optionA,
      b: s.questions.optionB,
      c: s.questions.optionC,
      d: s.questions.optionD,
      source: s.questions.source,
      pyqYear: s.questions.pyqYear,
    })
    .from(s.questions)
    .where(
      and(eq(s.questions.topicId, topicId), eq(s.questions.isVerified, true), eq(s.questions.isPublished, true)),
    )
    .orderBy(...(limit ? [desc(s.questions.isImportant), sql`random()`] : [asc(s.questions.createdAt), asc(s.questions.id)]))
    .limit(limit ?? 10_000);

  return rows.map((r) => ({
    id: r.id,
    text: r.text,
    options: [
      { key: "a", text: r.a },
      { key: "b", text: r.b },
      { key: "c", text: r.c },
      { key: "d", text: r.d },
    ],
    source: r.source,
    pyqYear: r.pyqYear,
  }));
}
