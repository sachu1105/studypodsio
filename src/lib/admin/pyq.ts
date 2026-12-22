import "server-only";

import { asc, eq } from "drizzle-orm";
import { getDb, schema as s } from "@/db";

export type PaperQuestionRow = {
  id: string;
  no: number | null;
  text: string;
  topic: string;
  topicPublished: boolean;
  isVerified: boolean;
  isPublished: boolean;
  isOutdated: boolean;
};

/** A paper's questions (objective or descriptive) in number order. */
export async function paperQuestions(paperId: string, type: "objective" | "descriptive"): Promise<PaperQuestionRow[]> {
  const db = getDb();
  if (type === "objective") {
    return db
      .select({
        id: s.questions.id,
        no: s.questions.pyqQuestionNo,
        text: s.questions.questionText,
        topic: s.topics.title,
        topicPublished: s.topics.isPublished,
        isVerified: s.questions.isVerified,
        isPublished: s.questions.isPublished,
        isOutdated: s.questions.isOutdated,
      })
      .from(s.questions)
      .innerJoin(s.topics, eq(s.topics.id, s.questions.topicId))
      .where(eq(s.questions.pyqPaperId, paperId))
      .orderBy(asc(s.questions.pyqQuestionNo), asc(s.questions.createdAt));
  }
  const rows = await db
    .select({
      id: s.descriptiveQuestions.id,
      no: s.descriptiveQuestions.pyqQuestionNo,
      text: s.descriptiveQuestions.promptMd,
      topic: s.topics.title,
      topicPublished: s.topics.isPublished,
      isPublished: s.descriptiveQuestions.isPublished,
    })
    .from(s.descriptiveQuestions)
    .innerJoin(s.topics, eq(s.topics.id, s.descriptiveQuestions.topicId))
    .where(eq(s.descriptiveQuestions.pyqPaperId, paperId))
    .orderBy(asc(s.descriptiveQuestions.pyqQuestionNo));
  return rows.map((r) => ({ ...r, isVerified: true, isOutdated: false }));
}

/** Problems an admin should fix before students rely on the paper. */
export async function paperWarnings(paperId: string, type: "objective" | "descriptive", rows?: PaperQuestionRow[]) {
  const qs = rows ?? (await paperQuestions(paperId, type));
  const items: string[] = [];
  const nos = qs.map((q) => q.no).filter((n): n is number => n !== null);
  const max = Math.max(0, ...nos);
  const have = new Set(nos);
  const missing: number[] = [];
  for (let i = 1; i <= max; i++) if (!have.has(i)) missing.push(i);
  if (missing.length) {
    items.push(`Missing question number${missing.length === 1 ? "" : "s"}: ${missing.slice(0, 15).join(", ")}${missing.length > 15 ? "…" : ""}`);
  }
  const noNumber = qs.filter((q) => q.no === null).length;
  if (noNumber) items.push(`${noNumber} question${noNumber === 1 ? " has" : "s have"} no question number`);
  const excluded = qs.filter((q) => !q.isVerified || !q.isPublished).length;
  if (excluded) items.push(`${excluded} question${excluded === 1 ? " is" : "s are"} unverified or hidden, so left out of the full test and the analysis`);
  const hiddenTopics = [...new Set(qs.filter((q) => !q.topicPublished).map((q) => q.topic))];
  if (hiddenTopics.length) {
    items.push(`Tagged with unpublished topic${hiddenTopics.length === 1 ? "" : "s"} (no topic page to link to): ${hiddenTopics.join(", ")}`);
  }
  return { questionCount: qs.filter((q) => q.isVerified && q.isPublished).length, items };
}
