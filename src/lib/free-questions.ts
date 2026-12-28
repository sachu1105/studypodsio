import "server-only";

import { and, asc, eq } from "drizzle-orm";
import { unstable_cache } from "next/cache";
import { getDb, isDbConfigured, schema as s } from "@/db";
import { CONTENT_TAG } from "@/lib/content";
import type { ClientQuestion } from "@/lib/practice";
import { siteConfig } from "@/lib/site";

/** How many questions anyone can answer on the home page before signing in. */
const FREE_LIMIT = 5;
/** Short enough for the question and all four options to fit on a phone's first screen. */
const MAX_QUESTION = 160;
const MAX_OPTION = 60;

export type FreeQuestion = ClientQuestion & { topic: { title: string; slug: string } };

/**
 * The fixed set of previous-paper questions on the home page, WITHOUT answers. Subjects take turns, each giving its
 * most asked topics first. Never from a paid paper: checkPracticeAnswer reveals these answers to signed-out visitors.
 */
export const getFreeQuestions = unstable_cache(
  async (): Promise<FreeQuestion[]> => {
    if (!isDbConfigured) return [];
    const rows = await getDb()
      .select({
        id: s.questions.id,
        text: s.questions.questionText,
        a: s.questions.optionA,
        b: s.questions.optionB,
        c: s.questions.optionC,
        d: s.questions.optionD,
        explanation: s.questions.explanationMd,
        pyqYear: s.questions.pyqYear,
        isOutdated: s.questions.isOutdated,
        access: s.pyqPapers.access,
        subjectId: s.topics.subjectId,
        topicTitle: s.topics.title,
        topicSlug: s.topics.slug,
        isStaticGk: s.topics.isStaticGk,
      })
      .from(s.questions)
      .innerJoin(s.topics, eq(s.topics.id, s.questions.topicId))
      .innerJoin(s.subjects, eq(s.subjects.id, s.topics.subjectId))
      .innerJoin(s.exams, eq(s.exams.id, s.subjects.examId))
      .innerJoin(s.pyqPapers, eq(s.pyqPapers.id, s.questions.pyqPaperId))
      .where(
        and(
          eq(s.exams.slug, siteConfig.defaultExamSlug),
          eq(s.questions.source, "pyq"),
          eq(s.questions.isVerified, true),
          eq(s.questions.isPublished, true),
          eq(s.topics.isPublished, true),
          eq(s.pyqPapers.isPublished, true),
        ),
      )
      .orderBy(asc(s.subjects.sortOrder), asc(s.topics.sortOrder), asc(s.questions.pyqQuestionNo), asc(s.questions.id));

    type Row = (typeof rows)[number];
    const byTopic = new Map<string, Row[]>();
    for (const r of rows) byTopic.set(r.topicSlug, [...(byTopic.get(r.topicSlug) ?? []), r]);
    const topics = [...byTopic.values()].sort((x, y) => y.length - x.length);

    const usable = (r: Row) =>
      r.access === "free" &&
      r.isStaticGk &&
      !r.isOutdated &&
      r.explanation.trim() !== "" &&
      r.text.length <= MAX_QUESTION &&
      [r.a, r.b, r.c, r.d].every((o) => o.length <= MAX_OPTION);

    // One queue per subject (in syllabus order): one question from each topic, most asked topic first, then a second…
    const queues = [...new Set(rows.map((r) => r.subjectId))].map((id) => {
      const pools = topics.filter((t) => t[0].subjectId === id).map((t) => t.filter(usable));
      const depth = Math.max(0, ...pools.map((p) => p.length));
      return Array.from({ length: depth }, (_, i) => pools.flatMap((p) => p[i] ?? [])).flat();
    });
    const picked: Row[] = [];
    while (picked.length < FREE_LIMIT && queues.some((q) => q.length)) {
      for (const q of queues) {
        const next = q.shift();
        if (next && picked.length < FREE_LIMIT) picked.push(next);
      }
    }

    return picked.map((r) => ({
      id: r.id,
      text: r.text,
      options: [
        { key: "a", text: r.a },
        { key: "b", text: r.b },
        { key: "c", text: r.c },
        { key: "d", text: r.d },
      ],
      source: "pyq",
      pyqYear: r.pyqYear,
      topic: { title: r.topicTitle, slug: r.topicSlug },
    }));
  },
  ["free-questions-v2"],
  { tags: [CONTENT_TAG], revalidate: 3600 },
);

export async function isFreeQuestion(id: string) {
  return (await getFreeQuestions()).some((q) => q.id === id);
}
