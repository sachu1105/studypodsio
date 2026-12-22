import { and, asc, count, eq, inArray, notInArray, sql } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as s from "@/db/schema";

/*
 * Keeps each previous-year paper's full timed test in step with the paper.
 * No "server-only" import: the seed script uses this too. Pass a transaction.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Tx = PgDatabase<PgQueryResultHKT, any, any>;

/** Newest papers first in lists. */
export const paperSortOrder = (year: number, type: "objective" | "descriptive") =>
  100_000 - year * 10 + (type === "objective" ? 0 : 1);

/**
 * Creates or updates the paper's test (kind pyq_full). For objective papers the test's questions are the
 * paper's verified + published questions in question-number order. Once students have attempted the test,
 * its questions and timing are frozen (new questions are appended, nothing is removed or re-timed).
 */
export async function syncPaperTest(tx: Tx, paperId: string) {
  const [paper] = await tx.select().from(s.pyqPapers).where(eq(s.pyqPapers.id, paperId));
  if (!paper) return null;

  let [test] = await tx.select().from(s.tests).where(eq(s.tests.pyqPaperId, paperId));
  const [{ n: attemptCount }] = test
    ? await tx.select({ n: count() }).from(s.attempts).where(eq(s.attempts.testId, test.id))
    : [{ n: 0 }];
  const frozen = Number(attemptCount) > 0;

  let questionCount = 0;
  if (paper.paperType === "descriptive") {
    const [{ n }] = await tx
      .select({ n: count() })
      .from(s.descriptiveQuestions)
      .where(and(eq(s.descriptiveQuestions.pyqPaperId, paperId), eq(s.descriptiveQuestions.isPublished, true)));
    questionCount = Number(n);
  }

  const base = {
    examId: paper.examId,
    title: paper.title,
    kind: "pyq_full" as const,
    pyqPaperId: paper.id,
    isFree: paper.access === "free",
    bundleId: paper.access === "bundle" ? paper.bundleId : null,
    sectioned: paper.paperType === "objective",
    // Objective papers: the student picks exam mode or practice mode (answer after each question).
    answerReveal: paper.paperType === "objective" ? ("user_choice" as const) : ("after_submit" as const),
    shuffleQuestions: false,
    shuffleOptions: false,
    sortOrder: paperSortOrder(paper.year, paper.paperType),
  };
  const timing = {
    durationMinutes: paper.durationMinutes,
    marksPerQuestion: paper.marksPerQuestion,
    negativeMark: paper.negativeMark,
  };

  if (!test) {
    [test] = await tx
      .insert(s.tests)
      .values({ ...base, ...timing, isPublished: false })
      .returning();
  } else {
    await tx
      .update(s.tests)
      .set({ ...base, ...(frozen ? {} : timing) })
      .where(eq(s.tests.id, test.id));
  }

  if (paper.paperType === "objective") {
    const wanted = await tx
      .select({ id: s.questions.id })
      .from(s.questions)
      .where(
        and(
          eq(s.questions.pyqPaperId, paperId),
          eq(s.questions.isVerified, true),
          eq(s.questions.isPublished, true),
        ),
      )
      .orderBy(asc(s.questions.pyqQuestionNo), asc(s.questions.createdAt));
    const wantedIds = wanted.map((w) => w.id);

    if (!frozen) {
      await tx
        .delete(s.testQuestions)
        .where(
          wantedIds.length
            ? and(eq(s.testQuestions.testId, test.id), notInArray(s.testQuestions.questionId, wantedIds))
            : eq(s.testQuestions.testId, test.id),
        );
      if (wantedIds.length) {
        await tx
          .insert(s.testQuestions)
          .values(wantedIds.map((questionId, sortOrder) => ({ testId: test.id, questionId, sortOrder })))
          .onConflictDoUpdate({
            target: [s.testQuestions.testId, s.testQuestions.questionId],
            set: { sortOrder: sql.raw("excluded.sort_order") },
          });
      }
    } else if (wantedIds.length) {
      const have = await tx
        .select({ id: s.testQuestions.questionId })
        .from(s.testQuestions)
        .where(and(eq(s.testQuestions.testId, test.id), inArray(s.testQuestions.questionId, wantedIds)));
      const haveIds = new Set(have.map((h) => h.id));
      const missing = wantedIds.filter((id) => !haveIds.has(id));
      if (missing.length) {
        const [{ m }] = await tx
          .select({ m: sql<number>`coalesce(max(${s.testQuestions.sortOrder}), -1)`.mapWith(Number) })
          .from(s.testQuestions)
          .where(eq(s.testQuestions.testId, test.id));
        await tx
          .insert(s.testQuestions)
          .values(missing.map((questionId, i) => ({ testId: test.id, questionId, sortOrder: m + 1 + i })));
      }
    }
    const [{ n }] = await tx.select({ n: count() }).from(s.testQuestions).where(eq(s.testQuestions.testId, test.id));
    questionCount = Number(n);
  }

  const isPublished = paper.isPublished && questionCount > 0;
  if (test.isPublished !== isPublished) {
    await tx.update(s.tests).set({ isPublished }).where(eq(s.tests.id, test.id));
  }
  return { testId: test.id, questionCount, frozen };
}
