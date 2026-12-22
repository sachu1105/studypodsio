import "server-only";

import { and, desc, eq, inArray, isNull, sql, type SQL } from "drizzle-orm";
import { getDb, schema as s } from "@/db";
import type { AttemptMode } from "@/db/schema";
import { siteConfig } from "@/lib/site";
import { PRACTICE_WINDOW_MINUTES } from "@/lib/test-modes";

/*
 * Tests a student generates for themselves (Create your own, topic / important quick mocks, retake wrong).
 * Built on the server from verified + published questions, saved as a private test owned by the student,
 * and started straight away.
 */

export const DEFAULT_NEGATIVE = 0.25;

export type OwnedTestSpec = {
  kind: "custom" | "topic" | "important" | "subject";
  title: string;
  topicIds?: string[];
  subjectIds?: string[];
  /** Use exactly these questions (retake wrong). */
  questionIds?: string[];
  count: number;
  /** Null: one minute per question. */
  minutes: number | null;
  mode: AttemptMode;
  onlyWrong?: boolean;
  onlyUnseen?: boolean;
  onlyImportant?: boolean;
  negativeMark: number;
};

export class EmptyPoolError extends Error {}

async function pickQuestions(userId: string, spec: OwnedTestSpec, examId: string) {
  const db = getDb();
  const owned = await db
    .select({ id: s.purchases.bundleId })
    .from(s.purchases)
    .where(and(eq(s.purchases.userId, userId), eq(s.purchases.status, "paid")));
  const ownedIds = owned.map((o) => o.id);

  const where: SQL[] = [
    eq(s.questions.isVerified, true),
    eq(s.questions.isPublished, true),
    eq(s.topics.isPublished, true),
    eq(s.subjects.kind, "objective"),
    eq(s.subjects.examId, examId),
    // Questions of paid previous-year papers only for those who bought them.
    sql`(${s.questions.pyqPaperId} is null or exists (
      select 1 from ${s.pyqPapers} p where p.id = ${s.questions.pyqPaperId}
      and (p.access = 'free' ${ownedIds.length ? sql`or p.bundle_id in (${sql.join(ownedIds.map((id) => sql`${id}`), sql`, `)})` : sql``})
    ))`,
  ];
  if (spec.questionIds) where.push(inArray(s.questions.id, spec.questionIds));
  if (spec.topicIds?.length) where.push(inArray(s.questions.topicId, spec.topicIds));
  if (spec.subjectIds?.length) where.push(inArray(s.questions.subjectId, spec.subjectIds));
  if (spec.onlyImportant) where.push(eq(s.questions.isImportant, true));
  const answeredBy = sql`select 1 from ${s.attemptAnswers} aa join ${s.attempts} a on a.id = aa.attempt_id
    where a.user_id = ${userId} and aa.question_id = ${s.questions.id} and aa.selected_option is not null`;
  if (spec.onlyWrong) {
    where.push(sql`exists (${answeredBy} and a.submitted_at is not null and aa.selected_option <> ${s.questions.correctOption})`);
  }
  if (spec.onlyUnseen) where.push(sql`not exists (${answeredBy})`);

  return db
    .select({ id: s.questions.id, subjectId: s.questions.subjectId, order: s.subjects.sortOrder })
    .from(s.questions)
    .innerJoin(s.topics, eq(s.topics.id, s.questions.topicId))
    .innerJoin(s.subjects, eq(s.subjects.id, s.questions.subjectId))
    .where(and(...where))
    .orderBy(sql`random()`)
    .limit(spec.count);
}

/** Creates the private test, its questions and an open attempt. Returns the test id. */
export async function createOwnedTest(userId: string, spec: OwnedTestSpec): Promise<string> {
  const db = getDb();
  const [exam] = await db.select({ id: s.exams.id }).from(s.exams).where(eq(s.exams.slug, siteConfig.defaultExamSlug));
  if (!exam) throw new EmptyPoolError("No exam.");
  const picked = await pickQuestions(userId, spec, exam.id);
  if (!picked.length) throw new EmptyPoolError("No questions match.");

  const subjects = new Set(picked.map((p) => p.subjectId));
  // Sections in paper order; random within each.
  const ordered = [...picked].sort((a, b) => a.order - b.order);
  const minutes = Math.min(600, Math.max(1, spec.minutes ?? ordered.length));

  return db.transaction(async (tx) => {
    const [test] = await tx
      .insert(s.tests)
      .values({
        examId: exam.id,
        title: spec.title,
        kind: spec.kind,
        ownerId: userId,
        topicId: spec.topicIds?.length === 1 ? spec.topicIds[0] : null,
        subjectId: spec.subjectIds?.length === 1 ? spec.subjectIds[0] : subjects.size === 1 ? [...subjects][0] : null,
        durationMinutes: minutes,
        marksPerQuestion: 1,
        negativeMark: spec.negativeMark,
        answerReveal: spec.mode === "practice" ? "per_question" : "after_submit",
        sectioned: subjects.size > 1,
        isFree: true,
        isPublished: true,
      })
      .returning({ id: s.tests.id });
    await tx.insert(s.testQuestions).values(ordered.map((q, i) => ({ testId: test.id, questionId: q.id, sortOrder: i })));
    await tx.insert(s.attempts).values({
      userId,
      testId: test.id,
      mode: spec.mode,
      expiresAt: sql`now() + make_interval(mins => ${spec.mode === "practice" ? PRACTICE_WINDOW_MINUTES : minutes})`,
    });
    return test.id;
  });
}

/** An unfinished generated test of the same kind and topic, to resume instead of creating another. */
export async function findOpenOwnedTest(userId: string, kind: OwnedTestSpec["kind"], topicId: string | null, subjectId: string | null) {
  const [row] = await getDb()
    .select({ id: s.tests.id })
    .from(s.tests)
    .innerJoin(s.attempts, and(eq(s.attempts.testId, s.tests.id), isNull(s.attempts.submittedAt)))
    .where(
      and(
        eq(s.tests.ownerId, userId),
        eq(s.tests.kind, kind),
        topicId ? eq(s.tests.topicId, topicId) : isNull(s.tests.topicId),
        subjectId ? eq(s.tests.subjectId, subjectId) : sql`true`,
        sql`${s.attempts.expiresAt} > now()`,
      ),
    )
    .orderBy(desc(s.tests.createdAt))
    .limit(1);
  return row?.id ?? null;
}

/** Verified + published important questions per topic (objective topics of the exam). */
export async function importantCounts(examSlug: string = siteConfig.defaultExamSlug) {
  const rows = await getDb()
    .select({ topicId: s.questions.topicId, subjectId: s.questions.subjectId, n: sql<number>`count(*)`.mapWith(Number) })
    .from(s.questions)
    .innerJoin(s.topics, eq(s.topics.id, s.questions.topicId))
    .innerJoin(s.subjects, eq(s.subjects.id, s.questions.subjectId))
    .innerJoin(s.exams, eq(s.exams.id, s.subjects.examId))
    .where(
      and(
        eq(s.exams.slug, examSlug),
        eq(s.questions.isImportant, true),
        eq(s.questions.isVerified, true),
        eq(s.questions.isPublished, true),
        eq(s.topics.isPublished, true),
      ),
    )
    .groupBy(s.questions.topicId, s.questions.subjectId);
  return rows;
}
