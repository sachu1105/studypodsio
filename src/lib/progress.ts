import "server-only";

import { and, asc, eq, isNotNull, sql } from "drizzle-orm";
import { getDb, schema as s } from "@/db";
import { siteConfig } from "@/lib/site";

/** A topic needs this many answered questions before it can count as weak. */
const MIN_ANSWERED = 3;

export type SubjectProgress = {
  id: string;
  name: string;
  topics: number;
  completed: number;
  answered: number;
  correct: number;
};

export type WeakTopic = {
  id: string;
  slug: string;
  title: string;
  subjectName: string;
  answered: number;
  correct: number;
  accuracy: number;
  questionCount: number;
};

/**
 * The account page's study progress: per objective subject, topics marked complete and accuracy across
 * submitted test answers; and the weakest topics (lowest accuracy, at least a few answers).
 */
export async function getUserProgress(userId: string, examSlug: string = siteConfig.defaultExamSlug) {
  const db = getDb();
  const topics = await db
    .select({
      id: s.topics.id,
      slug: s.topics.slug,
      title: s.topics.title,
      subjectId: s.subjects.id,
      subjectName: s.subjects.name,
      completed: s.topicProgress.completed,
      questionCount: sql<number>`(select count(*) from ${s.questions} q where q.topic_id = ${s.topics.id} and q.is_published and q.is_verified)`.mapWith(Number),
    })
    .from(s.topics)
    .innerJoin(s.subjects, eq(s.subjects.id, s.topics.subjectId))
    .innerJoin(s.exams, eq(s.exams.id, s.subjects.examId))
    .leftJoin(s.topicProgress, and(eq(s.topicProgress.topicId, s.topics.id), eq(s.topicProgress.userId, userId)))
    .where(and(eq(s.exams.slug, examSlug), eq(s.subjects.kind, "objective"), eq(s.topics.isPublished, true)))
    .orderBy(asc(s.subjects.sortOrder), asc(s.topics.sortOrder));

  const answers = await db
    .select({
      topicId: s.questions.topicId,
      answered: sql<number>`count(*)`.mapWith(Number),
      correct: sql<number>`count(*) filter (where ${s.attemptAnswers.selectedOption} = ${s.questions.correctOption})`.mapWith(Number),
    })
    .from(s.attemptAnswers)
    .innerJoin(s.attempts, eq(s.attempts.id, s.attemptAnswers.attemptId))
    .innerJoin(s.questions, eq(s.questions.id, s.attemptAnswers.questionId))
    .where(and(eq(s.attempts.userId, userId), isNotNull(s.attempts.submittedAt), isNotNull(s.attemptAnswers.selectedOption)))
    .groupBy(s.questions.topicId);
  const byTopic = new Map(answers.map((a) => [a.topicId, a]));

  const subjects = new Map<string, SubjectProgress>();
  const weak: WeakTopic[] = [];
  for (const t of topics) {
    const sub = subjects.get(t.subjectId) ?? { id: t.subjectId, name: t.subjectName, topics: 0, completed: 0, answered: 0, correct: 0 };
    const a = byTopic.get(t.id);
    sub.topics++;
    if (t.completed) sub.completed++;
    if (a) {
      sub.answered += a.answered;
      sub.correct += a.correct;
      if (a.answered >= MIN_ANSWERED && a.correct / a.answered < 0.7) {
        weak.push({
          id: t.id,
          slug: t.slug,
          title: t.title,
          subjectName: t.subjectName,
          answered: a.answered,
          correct: a.correct,
          accuracy: a.correct / a.answered,
          questionCount: t.questionCount,
        });
      }
    }
    subjects.set(t.subjectId, sub);
  }
  weak.sort((x, y) => x.accuracy - y.accuracy || y.answered - x.answered);
  return { subjects: [...subjects.values()], weak: weak.slice(0, 6), examSlug };
}
