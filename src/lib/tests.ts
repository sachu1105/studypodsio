import "server-only";

import { and, asc, count, desc, eq, inArray, isNotNull, isNull, or, sql } from "drizzle-orm";
import { getDb, schema as s } from "@/db";
import type { AnswerReveal, Attempt, AttemptMode, TestKind } from "@/db/schema";
import type { ClientQuestion } from "@/lib/practice";

/** Answers arriving this long after the deadline still count (network latency). */
export const SUBMIT_GRACE_MS = 10_000;

type DB = ReturnType<typeof getDb>;
type Tx = Parameters<Parameters<DB["transaction"]>[0]>[0];

export async function userHasBundle(userId: string, bundleId: string, db: DB | Tx = getDb()) {
  const [row] = await db
    .select({ id: s.purchases.id })
    .from(s.purchases)
    .where(and(eq(s.purchases.userId, userId), eq(s.purchases.bundleId, bundleId), eq(s.purchases.status, "paid")))
    .limit(1);
  return Boolean(row);
}

/** Bundles this student has paid for (or been granted). */
export async function ownedBundleIds(userId: string): Promise<Set<string>> {
  const rows = await getDb()
    .select({ id: s.purchases.bundleId })
    .from(s.purchases)
    .where(and(eq(s.purchases.userId, userId), eq(s.purchases.status, "paid")));
  return new Set(rows.map((r) => r.id));
}

export type TestListItem = {
  id: string;
  title: string;
  description: string;
  kind: TestKind;
  durationMinutes: number;
  marksPerQuestion: number;
  negativeMark: number;
  questionCount: number;
  isFree: boolean;
  bundle: { id: string; title: string; priceInr: number } | null;
  hasAccess: boolean;
  openAttemptId: string | null;
  attemptsCount: number;
  best: { score: number; maxScore: number } | null;
  answerReveal: AnswerReveal;
  sectioned: boolean;
  instructionsMd: string;
  subjectId: string | null;
  topicId: string | null;
  pyqPaperId: string | null;
  pyqYear: number | null;
  /** A private test the student generated. */
  isOwned: boolean;
  createdAt: string;
};

/**
 * Published tests (active exams) the user can see, with access and attempt summary. Private tests
 * (custom, generated) are only ever returned to their owner. Descriptive papers are not MCQ tests.
 */
export async function getTestsForUser(
  userId: string,
  opts: { kinds?: TestKind[]; testId?: string; ownedOnly?: boolean } = {},
): Promise<TestListItem[]> {
  const db = getDb();
  const where = [
    eq(s.tests.isPublished, true),
    eq(s.exams.isActive, true),
    opts.ownedOnly ? eq(s.tests.ownerId, userId) : or(isNull(s.tests.ownerId), eq(s.tests.ownerId, userId)),
    sql`${s.pyqPapers.paperType} is distinct from 'descriptive'`,
  ];
  if (opts.kinds?.length) where.push(inArray(s.tests.kind, opts.kinds));
  if (opts.testId) where.push(eq(s.tests.id, opts.testId));

  const tests = await db
    .select({
      id: s.tests.id,
      title: s.tests.title,
      description: s.tests.description,
      kind: s.tests.kind,
      durationMinutes: s.tests.durationMinutes,
      marksPerQuestion: s.tests.marksPerQuestion,
      negativeMark: s.tests.negativeMark,
      isFree: s.tests.isFree,
      answerReveal: s.tests.answerReveal,
      sectioned: s.tests.sectioned,
      instructionsMd: s.tests.instructionsMd,
      subjectId: s.tests.subjectId,
      topicId: s.tests.topicId,
      pyqPaperId: s.tests.pyqPaperId,
      pyqYear: s.pyqPapers.year,
      ownerId: s.tests.ownerId,
      createdAt: s.tests.createdAt,
      bundleId: s.bundles.id,
      bundleTitle: s.bundles.title,
      bundlePrice: s.bundles.priceInr,
      bundleActive: s.bundles.isActive,
    })
    .from(s.tests)
    .innerJoin(s.exams, eq(s.exams.id, s.tests.examId))
    .leftJoin(s.bundles, eq(s.bundles.id, s.tests.bundleId))
    .leftJoin(s.pyqPapers, eq(s.pyqPapers.id, s.tests.pyqPaperId))
    .where(and(...where))
    .orderBy(desc(s.tests.isFree), asc(s.tests.sortOrder), desc(s.tests.createdAt), asc(s.tests.title));

  if (tests.length === 0) return [];
  const ids = tests.map((t) => t.id);

  const [qCounts, purchased, attemptRows] = await Promise.all([
    db
      .select({ testId: s.testQuestions.testId, n: count() })
      .from(s.testQuestions)
      .where(inArray(s.testQuestions.testId, ids))
      .groupBy(s.testQuestions.testId),
    db
      .select({ bundleId: s.purchases.bundleId })
      .from(s.purchases)
      .where(and(eq(s.purchases.userId, userId), eq(s.purchases.status, "paid"))),
    db
      .select({
        id: s.attempts.id,
        testId: s.attempts.testId,
        submittedAt: s.attempts.submittedAt,
        expiresAt: s.attempts.expiresAt,
        score: s.attempts.score,
        maxScore: s.attempts.maxScore,
      })
      .from(s.attempts)
      .where(and(eq(s.attempts.userId, userId), inArray(s.attempts.testId, ids))),
  ]);

  const qCount = new Map(qCounts.map((r) => [r.testId, Number(r.n)]));
  const owned = new Set(purchased.map((p) => p.bundleId));

  return tests.map((t) => {
    const mine = attemptRows.filter((a) => a.testId === t.id);
    const submitted = mine.filter((a) => a.submittedAt && a.score !== null);
    const open = mine.find((a) => !a.submittedAt);
    const best = submitted.reduce<TestListItem["best"]>(
      (acc, a) => (!acc || a.score! > acc.score ? { score: a.score!, maxScore: a.maxScore ?? 0 } : acc),
      null,
    );
    const bundle = t.bundleId ? { id: t.bundleId, title: t.bundleTitle!, priceInr: t.bundlePrice! } : null;
    return {
      id: t.id,
      title: t.title,
      description: t.description,
      kind: t.kind,
      durationMinutes: t.durationMinutes,
      marksPerQuestion: t.marksPerQuestion,
      negativeMark: t.negativeMark,
      questionCount: qCount.get(t.id) ?? 0,
      isFree: t.isFree,
      bundle: bundle && (t.bundleActive || owned.has(bundle.id)) ? bundle : null,
      hasAccess: t.ownerId === userId || t.isFree || (t.bundleId ? owned.has(t.bundleId) : false),
      openAttemptId: open ? open.id : null,
      attemptsCount: submitted.length,
      best,
      answerReveal: t.answerReveal,
      sectioned: t.sectioned,
      instructionsMd: t.instructionsMd,
      subjectId: t.subjectId,
      topicId: t.topicId,
      pyqPaperId: t.pyqPaperId,
      pyqYear: t.pyqYear,
      isOwned: t.ownerId === userId,
      createdAt: t.createdAt.toISOString(),
    };
  });
}

export async function getTestForUser(userId: string, testId: string) {
  const [test] = await getTestsForUser(userId, { testId });
  return test ?? null;
}

export type TestSection = { id: string; name: string; count: number; syllabusMarks: number | null };

type TestQuestionRow = {
  id: string;
  text: string;
  a: string;
  b: string;
  c: string;
  d: string;
  source: "manual" | "ai" | "pyq";
  pyqYear: number | null;
  isOutdated: boolean;
  subjectId: string;
  subjectName: string;
  subjectMarks: number | null;
  subjectOrder: number;
};

/** The test's questions in paper order. Sectioned tests are grouped by section (stable within a section). */
export async function testQuestionRows(testId: string, sectioned: boolean, db: DB | Tx = getDb()): Promise<TestQuestionRow[]> {
  const rows = await db
    .select({
      id: s.questions.id,
      text: s.questions.questionText,
      a: s.questions.optionA,
      b: s.questions.optionB,
      c: s.questions.optionC,
      d: s.questions.optionD,
      source: s.questions.source,
      pyqYear: s.questions.pyqYear,
      isOutdated: s.questions.isOutdated,
      subjectId: s.subjects.id,
      subjectName: s.subjects.name,
      subjectMarks: s.subjects.marks,
      subjectOrder: s.subjects.sortOrder,
    })
    .from(s.testQuestions)
    .innerJoin(s.questions, eq(s.questions.id, s.testQuestions.questionId))
    .innerJoin(s.subjects, eq(s.subjects.id, s.questions.subjectId))
    .where(eq(s.testQuestions.testId, testId))
    .orderBy(asc(s.testQuestions.sortOrder), asc(s.questions.id));
  if (!sectioned) return rows;
  return rows
    .map((r, i) => ({ r, i }))
    .sort((x, y) => x.r.subjectOrder - y.r.subjectOrder || x.i - y.i)
    .map((x) => x.r);
}

/** Section breakup for the intro screen and results. */
export function sectionsOf(rows: Pick<TestQuestionRow, "subjectId" | "subjectName" | "subjectMarks">[]): TestSection[] {
  const out: TestSection[] = [];
  for (const r of rows) {
    const last = out.find((x) => x.id === r.subjectId);
    if (last) last.count++;
    else out.push({ id: r.subjectId, name: r.subjectName, count: 1, syllabusMarks: r.subjectMarks });
  }
  return out;
}

export async function getTestSections(testId: string, sectioned: boolean) {
  return sectionsOf(await testQuestionRows(testId, sectioned));
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Per-attempt order for shuffled tests (within sections when sectioned). Null when nothing shuffles. */
export function buildLayout(
  test: { sectioned: boolean; shuffleQuestions: boolean; shuffleOptions: boolean },
  rows: Pick<TestQuestionRow, "id" | "subjectId">[],
): Attempt["layout"] {
  if (!test.shuffleQuestions && !test.shuffleOptions) return null;
  const layout: NonNullable<Attempt["layout"]> = {};
  if (test.shuffleQuestions) {
    if (test.sectioned) {
      const groups = new Map<string, string[]>();
      for (const r of rows) groups.set(r.subjectId, [...(groups.get(r.subjectId) ?? []), r.id]);
      layout.questions = [...groups.values()].flatMap((ids) => shuffle(ids));
    } else layout.questions = shuffle(rows.map((r) => r.id));
  }
  if (test.shuffleOptions) {
    layout.options = Object.fromEntries(rows.map((r) => [r.id, shuffle(["a", "b", "c", "d"]).join("")]));
  }
  return layout;
}

/**
 * Scores an attempt on the server and marks it submitted. Idempotent: a second call returns
 * the existing result. The row is locked so concurrent submits (manual + timer) can't double-score.
 */
export async function scoreAndSubmitAttempt(attemptId: string, userId: string) {
  return getDb().transaction(async (tx) => {
    const [attempt] = await tx
      .select()
      .from(s.attempts)
      .where(and(eq(s.attempts.id, attemptId), eq(s.attempts.userId, userId)))
      .for("update");
    if (!attempt) return null;
    if (attempt.submittedAt) return attempt;

    const [test] = await tx
      .select({
        marks: s.tests.marksPerQuestion,
        negative: s.tests.negativeMark,
        paperId: s.pyqPapers.id,
        paperType: s.pyqPapers.paperType,
      })
      .from(s.tests)
      .leftJoin(s.pyqPapers, eq(s.pyqPapers.id, s.tests.pyqPaperId))
      .where(eq(s.tests.id, attempt.testId));

    const now = new Date();
    const submittedAt = now > attempt.expiresAt ? attempt.expiresAt : now;

    // A timed descriptive paper: answers are self-scored later; lock the answer boxes now.
    if (test?.paperType === "descriptive" && test.paperId) {
      const qs = await tx
        .select({ id: s.descriptiveQuestions.id, marks: s.descriptiveQuestions.marks })
        .from(s.descriptiveQuestions)
        .where(and(eq(s.descriptiveQuestions.pyqPaperId, test.paperId), eq(s.descriptiveQuestions.isPublished, true)));
      const boxes = await tx
        .update(s.descriptiveAttempts)
        .set({ submittedAt })
        .where(eq(s.descriptiveAttempts.testAttemptId, attempt.id))
        .returning({ qid: s.descriptiveAttempts.descriptiveQuestionId, words: s.descriptiveAttempts.wordCount });
      const answered = new Set(boxes.filter((b) => b.words > 0).map((b) => b.qid));
      const [updated] = await tx
        .update(s.attempts)
        .set({
          submittedAt,
          score: null,
          maxScore: Math.round(qs.reduce((a, q) => a + q.marks, 0) * 100) / 100,
          correct: null,
          wrong: null,
          unanswered: qs.filter((q) => !answered.has(q.id)).length,
        })
        .where(eq(s.attempts.id, attempt.id))
        .returning();
      return updated;
    }

    const key = await tx
      .select({ questionId: s.testQuestions.questionId, correct: s.questions.correctOption })
      .from(s.testQuestions)
      .innerJoin(s.questions, eq(s.questions.id, s.testQuestions.questionId))
      .where(eq(s.testQuestions.testId, attempt.testId));

    const answers = await tx
      .select({ questionId: s.attemptAnswers.questionId, selected: s.attemptAnswers.selectedOption })
      .from(s.attemptAnswers)
      .where(eq(s.attemptAnswers.attemptId, attempt.id));
    const selected = new Map(answers.map((a) => [a.questionId, a.selected]));

    let correct = 0;
    let wrong = 0;
    for (const k of key) {
      const pick = selected.get(k.questionId);
      if (!pick) continue;
      if (pick === k.correct) correct++;
      else wrong++;
    }
    const unanswered = key.length - correct - wrong;
    const marks = test?.marks ?? 1;
    const negative = test?.negative ?? 0;
    const score = Math.round((correct * marks - wrong * negative) * 100) / 100;
    const maxScore = Math.round(key.length * marks * 100) / 100;

    const [updated] = await tx
      .update(s.attempts)
      .set({ submittedAt, score, maxScore, correct, wrong, unanswered })
      .where(eq(s.attempts.id, attempt.id))
      .returning();
    return updated;
  });
}

/** Submits any of the user's attempts whose time ran out without a submit (e.g. closed tab). */
export async function finaliseExpiredAttempts(userId: string) {
  const expired = await getDb()
    .select({ id: s.attempts.id })
    .from(s.attempts)
    .where(
      and(
        eq(s.attempts.userId, userId),
        isNull(s.attempts.submittedAt),
        sql`${s.attempts.expiresAt} < now() - make_interval(secs => ${SUBMIT_GRACE_MS / 1000})`,
      ),
    );
  for (const a of expired) await scoreAndSubmitAttempt(a.id, userId);
  return expired.length;
}

type Opt = "a" | "b" | "c" | "d";

export type RunnerQuestion = ClientQuestion & { sectionId: string; isOutdated: boolean };
export type AttemptForRunner = {
  attemptId: string;
  testId: string;
  title: string;
  mode: AttemptMode;
  startedAt: string;
  expiresAt: string;
  serverNow: string;
  marksPerQuestion: number;
  negativeMark: number;
  sectioned: boolean;
  sections: { id: string; name: string; start: number; end: number }[];
  /** In display order; options already in the attempt's order (stored answers use the original keys). */
  questions: RunnerQuestion[];
  /** A row exists = visited. */
  answers: Record<string, { selected: Opt | null; marked: boolean; seconds: number }>;
  /** Practice mode: questions already checked, with their correct option. */
  revealed: Record<string, Opt>;
};

/** The user's open attempt for a test, with questions WITHOUT answers (except checked practice questions). */
export async function getOpenAttempt(userId: string, testId: string): Promise<AttemptForRunner | null> {
  const db = getDb();
  const [attempt] = await db
    .select({
      id: s.attempts.id,
      startedAt: s.attempts.startedAt,
      expiresAt: s.attempts.expiresAt,
      mode: s.attempts.mode,
      layout: s.attempts.layout,
      title: s.tests.title,
      marks: s.tests.marksPerQuestion,
      negative: s.tests.negativeMark,
      sectioned: s.tests.sectioned,
    })
    .from(s.attempts)
    .innerJoin(s.tests, eq(s.tests.id, s.attempts.testId))
    .where(and(eq(s.attempts.userId, userId), eq(s.attempts.testId, testId), isNull(s.attempts.submittedAt)));
  if (!attempt) return null;

  const [rows, saved] = await Promise.all([
    testQuestionRows(testId, attempt.sectioned, db),
    db
      .select({
        questionId: s.attemptAnswers.questionId,
        selected: s.attemptAnswers.selectedOption,
        marked: s.attemptAnswers.isMarkedForReview,
        seconds: s.attemptAnswers.timeSpentSeconds,
        revealedAt: s.attemptAnswers.revealedAt,
        correct: s.questions.correctOption,
      })
      .from(s.attemptAnswers)
      .innerJoin(s.questions, eq(s.questions.id, s.attemptAnswers.questionId))
      .where(eq(s.attemptAnswers.attemptId, attempt.id)),
  ]);

  // Apply the attempt's shuffle (new questions added to a test later go at the end of their section).
  let ordered = rows;
  const order = attempt.layout?.questions;
  if (order?.length) {
    const pos = new Map(order.map((id, i) => [id, i]));
    ordered = rows
      .map((r, i) => ({ r, i }))
      .sort((x, y) => {
        if (attempt.sectioned && x.r.subjectOrder !== y.r.subjectOrder) return x.r.subjectOrder - y.r.subjectOrder;
        return (pos.get(x.r.id) ?? 10_000 + x.i) - (pos.get(y.r.id) ?? 10_000 + y.i);
      })
      .map((x) => x.r);
  }
  const optOrder = attempt.layout?.options ?? {};

  const sections: AttemptForRunner["sections"] = [];
  ordered.forEach((r, i) => {
    const last = sections.at(-1);
    if (last && last.id === r.subjectId) last.end = i;
    else sections.push({ id: r.subjectId, name: r.subjectName, start: i, end: i });
  });

  return {
    attemptId: attempt.id,
    testId,
    title: attempt.title,
    mode: attempt.mode,
    startedAt: attempt.startedAt.toISOString(),
    expiresAt: attempt.expiresAt.toISOString(),
    serverNow: new Date().toISOString(),
    marksPerQuestion: attempt.marks,
    negativeMark: attempt.negative,
    sectioned: attempt.sectioned && sections.length > 1,
    sections,
    questions: ordered.map((r) => {
      const text: Record<Opt, string> = { a: r.a, b: r.b, c: r.c, d: r.d };
      const keys = ((optOrder[r.id] ?? "abcd").split("") as Opt[]).filter((k) => k in text);
      return {
        id: r.id,
        text: r.text,
        options: (keys.length === 4 ? keys : (["a", "b", "c", "d"] as Opt[])).map((key) => ({ key, text: text[key] })),
        source: r.source,
        pyqYear: r.pyqYear,
        isOutdated: r.isOutdated,
        sectionId: r.subjectId,
      };
    }),
    answers: Object.fromEntries(saved.map((a) => [a.questionId, { selected: a.selected, marked: a.marked, seconds: a.seconds }])),
    revealed:
      attempt.mode === "practice"
        ? Object.fromEntries(saved.filter((a) => a.revealedAt).map((a) => [a.questionId, a.correct]))
        : {},
  };
}

/** Explanations of the practice questions already checked in an attempt (for a reload mid-test). */
export async function revealedExplanations(attemptId: string) {
  const rows = await getDb()
    .select({ id: s.questions.id, md: s.questions.explanationMd })
    .from(s.attemptAnswers)
    .innerJoin(s.questions, eq(s.questions.id, s.attemptAnswers.questionId))
    .where(and(eq(s.attemptAnswers.attemptId, attemptId), isNotNull(s.attemptAnswers.revealedAt)));
  return rows;
}
