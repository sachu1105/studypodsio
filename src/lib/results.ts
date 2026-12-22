import "server-only";

import { and, asc, eq, isNotNull } from "drizzle-orm";
import { getDb, schema as s } from "@/db";
import { testQuestionRows } from "@/lib/tests";

type Opt = "a" | "b" | "c" | "d";
export type ReviewStatus = "correct" | "wrong" | "unanswered";

/** Everything the results page shows for one submitted attempt (answers included: it is over). */
export async function getAttemptResult(attemptId: string) {
  const db = getDb();
  const [attempt] = await db
    .select({
      id: s.attempts.id,
      userId: s.attempts.userId,
      testId: s.attempts.testId,
      mode: s.attempts.mode,
      startedAt: s.attempts.startedAt,
      submittedAt: s.attempts.submittedAt,
      score: s.attempts.score,
      maxScore: s.attempts.maxScore,
      correct: s.attempts.correct,
      wrong: s.attempts.wrong,
      unanswered: s.attempts.unanswered,
      title: s.tests.title,
      kind: s.tests.kind,
      ownerId: s.tests.ownerId,
      sectioned: s.tests.sectioned,
      pyqPaperId: s.tests.pyqPaperId,
      negativeMark: s.tests.negativeMark,
      marks: s.tests.marksPerQuestion,
      examSlug: s.exams.slug,
      layout: s.attempts.layout,
    })
    .from(s.attempts)
    .innerJoin(s.tests, eq(s.tests.id, s.attempts.testId))
    .innerJoin(s.exams, eq(s.exams.id, s.tests.examId))
    .where(eq(s.attempts.id, attemptId));
  if (!attempt) return null;
  if (!attempt.submittedAt) return { attempt, submitted: false as const };

  const [qrows, key, answers, ranking, history] = await Promise.all([
    testQuestionRows(attempt.testId, attempt.sectioned, db),
    db
      .select({
        id: s.questions.id,
        correct: s.questions.correctOption,
        explanation: s.questions.explanationMd,
        topicId: s.topics.id,
        topicSlug: s.topics.slug,
        topicTitle: s.topics.title,
        topicPublished: s.topics.isPublished,
      })
      .from(s.testQuestions)
      .innerJoin(s.questions, eq(s.questions.id, s.testQuestions.questionId))
      .innerJoin(s.topics, eq(s.topics.id, s.questions.topicId))
      .where(eq(s.testQuestions.testId, attempt.testId)),
    db
      .select({
        questionId: s.attemptAnswers.questionId,
        selected: s.attemptAnswers.selectedOption,
        marked: s.attemptAnswers.isMarkedForReview,
        seconds: s.attemptAnswers.timeSpentSeconds,
      })
      .from(s.attemptAnswers)
      .where(eq(s.attemptAnswers.attemptId, attempt.id)),
    // Rank among exam-mode attempts of a shared test.
    attempt.ownerId === null && attempt.mode === "exam"
      ? db
          .select({ score: s.attempts.score })
          .from(s.attempts)
          .where(and(eq(s.attempts.testId, attempt.testId), eq(s.attempts.mode, "exam"), isNotNull(s.attempts.submittedAt)))
      : Promise.resolve(null),
    db
      .select({
        id: s.attempts.id,
        score: s.attempts.score,
        maxScore: s.attempts.maxScore,
        submittedAt: s.attempts.submittedAt,
        mode: s.attempts.mode,
      })
      .from(s.attempts)
      .where(and(eq(s.attempts.testId, attempt.testId), eq(s.attempts.userId, attempt.userId), isNotNull(s.attempts.submittedAt)))
      .orderBy(asc(s.attempts.submittedAt)),
  ]);

  const keyBy = new Map(key.map((k) => [k.id, k]));
  const ansBy = new Map(answers.map((a) => [a.questionId, a]));
  // Show questions and options in the order this student saw them (shuffled tests store a layout).
  const order = attempt.layout?.questions;
  if (order?.length) {
    const pos = new Map(order.map((id, i) => [id, i]));
    qrows.sort((x, y) => (pos.get(x.id) ?? Infinity) - (pos.get(y.id) ?? Infinity));
  }
  const optOrder = attempt.layout?.options ?? {};
  const review = qrows.map((r, i) => {
    const k = keyBy.get(r.id)!;
    const a = ansBy.get(r.id);
    const selected = (a?.selected ?? null) as Opt | null;
    const status: ReviewStatus = !selected ? "unanswered" : selected === k.correct ? "correct" : "wrong";
    return {
      id: r.id,
      number: i + 1,
      text: r.text,
      options: { a: r.a, b: r.b, c: r.c, d: r.d } as Record<Opt, string>,
      /** Option keys in display order; the letter shown is the position, not the key. */
      optionOrder: (optOrder[r.id]?.length === 4 ? optOrder[r.id].split("") : ["a", "b", "c", "d"]) as Opt[],
      correct: k.correct as Opt,
      explanation: k.explanation,
      selected,
      marked: a?.marked ?? false,
      seconds: a?.seconds ?? 0,
      status,
      isOutdated: r.isOutdated,
      pyqYear: r.pyqYear,
      section: { id: r.subjectId, name: r.subjectName },
      topic: { id: k.topicId, slug: k.topicSlug, title: k.topicTitle, published: k.topicPublished },
    };
  });

  const marks = attempt.marks;
  const neg = attempt.negativeMark;
  const sections = new Map<string, { id: string; name: string; total: number; correct: number; wrong: number; score: number }>();
  const topics = new Map<string, { id: string; slug: string; title: string; published: boolean; total: number; correct: number; wrong: number }>();
  for (const r of review) {
    const sec = sections.get(r.section.id) ?? { ...r.section, total: 0, correct: 0, wrong: 0, score: 0 };
    sec.total++;
    if (r.status === "correct") {
      sec.correct++;
      sec.score += marks;
    } else if (r.status === "wrong") {
      sec.wrong++;
      sec.score -= neg;
    }
    sections.set(r.section.id, sec);
    const t = topics.get(r.topic.id) ?? { ...r.topic, total: 0, correct: 0, wrong: 0 };
    t.total++;
    if (r.status === "correct") t.correct++;
    if (r.status === "wrong") t.wrong++;
    topics.set(r.topic.id, t);
  }
  const topicList = [...topics.values()]
    .map((t) => ({ ...t, accuracy: t.total ? t.correct / t.total : 0 }))
    .sort((a, b) => a.accuracy - b.accuracy || b.total - a.total || a.title.localeCompare(b.title));

  const timed = review.filter((r) => r.seconds > 0).map((r) => r.seconds).sort((a, b) => a - b);
  const median = timed.length ? timed[Math.floor(timed.length / 2)] : 0;
  const slowAfter = Math.max(60, median * 2);

  let rank: { position: number; of: number; percentile: number } | null = null;
  if (ranking && ranking.length > 1 && attempt.score !== null) {
    const higher = ranking.filter((r) => (r.score ?? 0) > attempt.score!).length;
    const lower = ranking.filter((r) => (r.score ?? 0) < attempt.score!).length;
    rank = { position: higher + 1, of: ranking.length, percentile: Math.round((lower / (ranking.length - 1)) * 100) };
  }

  return {
    submitted: true as const,
    attempt: { ...attempt, submittedAt: attempt.submittedAt },
    review,
    sections: [...sections.values()].map((x) => ({ ...x, score: Math.round(x.score * 100) / 100 })),
    topics: topicList,
    time: { median, slowAfter, count: timed.length, total: timed.reduce((a, b) => a + b, 0) },
    rank,
    history: history.map((h) => ({ ...h, submittedAt: h.submittedAt! })),
  };
}
