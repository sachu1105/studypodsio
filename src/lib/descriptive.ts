import "server-only";

import { and, asc, count, desc, eq, inArray, isNotNull, isNull, sql } from "drizzle-orm";
import { unstable_cache } from "next/cache";
import { getDb, isDbConfigured, schema as s } from "@/db";
import type { RubricPoint } from "@/db/schema";
import { CONTENT_TAG } from "@/lib/content";
import { siteConfig } from "@/lib/site";
import { userHasBundle } from "@/lib/tests";

/*
 * Descriptive test: writing types (topics under the exam's descriptive section), their guides and questions,
 * and students' written answers. Public reads are cached with the content tag. Model answers and rubrics are
 * never in cached data: they are read per request, after the student has submitted.
 */

const cacheOpts = { tags: [CONTENT_TAG], revalidate: 3600 };

/** Path segments under /descriptive that are not writing types. Admins can't use them as type slugs. */
export const RESERVED_TYPE_SLUGS = ["write", "paper", "answers", "results"];

export type WritingTypeSummary = {
  id: string;
  slug: string;
  title: string;
  contentMd: string;
  weightageNote: string;
  guideCount: number;
  questionCount: number;
  importantCount: number;
  pyqCount: number;
};

export const getWritingTypes = unstable_cache(
  async (examSlug: string = siteConfig.defaultExamSlug): Promise<WritingTypeSummary[]> => {
    if (!isDbConfigured) return [];
    const db = getDb();
    const types = await db
      .select({
        id: s.topics.id,
        slug: s.topics.slug,
        title: s.topics.title,
        contentMd: s.topics.contentMd,
        weightageNote: s.topics.weightageNote,
      })
      .from(s.topics)
      .innerJoin(s.subjects, eq(s.subjects.id, s.topics.subjectId))
      .innerJoin(s.exams, eq(s.exams.id, s.subjects.examId))
      .where(and(eq(s.exams.slug, examSlug), eq(s.subjects.kind, "descriptive"), eq(s.topics.isPublished, true)))
      .orderBy(asc(s.subjects.sortOrder), asc(s.topics.sortOrder), asc(s.topics.title));
    if (!types.length) return [];
    const ids = types.map((t) => t.id);
    const [guides, qs] = await Promise.all([
      db
        .select({ topicId: s.writingGuides.topicId, n: count() })
        .from(s.writingGuides)
        .where(and(inArray(s.writingGuides.topicId, ids), eq(s.writingGuides.isPublished, true)))
        .groupBy(s.writingGuides.topicId),
      db
        .select({
          topicId: s.descriptiveQuestions.topicId,
          n: count(),
          important: sql<number>`count(*) filter (where ${s.descriptiveQuestions.isImportant})`.mapWith(Number),
          pyq: sql<number>`count(*) filter (where ${s.pyqPapers.id} is not null)`.mapWith(Number),
        })
        .from(s.descriptiveQuestions)
        .leftJoin(s.pyqPapers, and(eq(s.pyqPapers.id, s.descriptiveQuestions.pyqPaperId), eq(s.pyqPapers.isPublished, true)))
        .where(and(inArray(s.descriptiveQuestions.topicId, ids), eq(s.descriptiveQuestions.isPublished, true)))
        .groupBy(s.descriptiveQuestions.topicId),
    ]);
    const g = new Map(guides.map((r) => [r.topicId, Number(r.n)]));
    const q = new Map(qs.map((r) => [r.topicId, r]));
    return types.map((t) => ({
      ...t,
      guideCount: g.get(t.id) ?? 0,
      questionCount: Number(q.get(t.id)?.n ?? 0),
      importantCount: q.get(t.id)?.important ?? 0,
      pyqCount: q.get(t.id)?.pyq ?? 0,
    }));
  },
  ["descriptive-types"],
  cacheOpts,
);

export type PaperRef = {
  id: string;
  year: number;
  title: string;
  access: "free" | "bundle";
  bundle: { id: string; title: string; priceInr: number } | null;
};

export type DescriptiveQuestionCard = {
  id: string;
  promptMd: string;
  hasPassage: boolean;
  wordLimit: number | null;
  marks: number;
  suggestedMinutes: number | null;
  isImportant: boolean;
  paper: PaperRef | null;
  pyqQuestionNo: number | null;
};

const questionCols = {
  q: {
    id: s.descriptiveQuestions.id,
    promptMd: s.descriptiveQuestions.promptMd,
    passageMd: s.descriptiveQuestions.passageMd,
    instructionsMd: s.descriptiveQuestions.instructionsMd,
    wordLimit: s.descriptiveQuestions.wordLimit,
    marks: s.descriptiveQuestions.marks,
    suggestedMinutes: s.descriptiveQuestions.suggestedMinutes,
    isImportant: s.descriptiveQuestions.isImportant,
    pyqQuestionNo: s.descriptiveQuestions.pyqQuestionNo,
  },
  paperId: s.pyqPapers.id,
  paperYear: s.pyqPapers.year,
  paperTitle: s.pyqPapers.title,
  paperAccess: s.pyqPapers.access,
  bundleId: s.bundles.id,
  bundleTitle: s.bundles.title,
  bundlePrice: s.bundles.priceInr,
};

type QuestionRow = {
  paperId: string | null;
  paperYear: number | null;
  paperTitle: string | null;
  paperAccess: "free" | "bundle" | null;
  bundleId: string | null;
  bundleTitle: string | null;
  bundlePrice: number | null;
};

function paperOf(r: QuestionRow): PaperRef | null {
  if (!r.paperId) return null;
  return {
    id: r.paperId,
    year: r.paperYear!,
    title: r.paperTitle!,
    access: r.paperAccess!,
    // A free paper may remember its bundle for later; only a paid paper is "in" it.
    bundle: r.paperAccess === "bundle" && r.bundleId ? { id: r.bundleId, title: r.bundleTitle!, priceInr: r.bundlePrice! } : null,
  };
}

/** Unpublished papers hide their questions too. */
const visiblePaper = sql`(${s.descriptiveQuestions.pyqPaperId} is null or ${s.pyqPapers.isPublished})`;

export const getWritingType = unstable_cache(
  async (slug: string) => {
    if (!isDbConfigured) return null;
    const db = getDb();
    const [type] = await db
      .select({
        id: s.topics.id,
        slug: s.topics.slug,
        title: s.topics.title,
        contentMd: s.topics.contentMd,
        weightageNote: s.topics.weightageNote,
      })
      .from(s.topics)
      .innerJoin(s.subjects, eq(s.subjects.id, s.topics.subjectId))
      .where(and(eq(s.topics.slug, slug), eq(s.subjects.kind, "descriptive"), eq(s.topics.isPublished, true)));
    if (!type) return null;
    const [guides, rows] = await Promise.all([
      db
        .select({ id: s.writingGuides.id, title: s.writingGuides.title, contentMd: s.writingGuides.contentMd })
        .from(s.writingGuides)
        .where(and(eq(s.writingGuides.topicId, type.id), eq(s.writingGuides.isPublished, true)))
        .orderBy(asc(s.writingGuides.sortOrder), asc(s.writingGuides.createdAt)),
      db
        .select(questionCols)
        .from(s.descriptiveQuestions)
        .leftJoin(s.pyqPapers, eq(s.pyqPapers.id, s.descriptiveQuestions.pyqPaperId))
        .leftJoin(s.bundles, eq(s.bundles.id, s.pyqPapers.bundleId))
        .where(and(eq(s.descriptiveQuestions.topicId, type.id), eq(s.descriptiveQuestions.isPublished, true), visiblePaper))
        .orderBy(desc(s.descriptiveQuestions.isImportant), asc(s.descriptiveQuestions.sortOrder), desc(s.pyqPapers.year), asc(s.descriptiveQuestions.createdAt)),
    ]);
    const questions: DescriptiveQuestionCard[] = rows.map((r) => ({
      id: r.q.id,
      promptMd: r.q.promptMd,
      hasPassage: r.q.passageMd.trim().length > 0,
      wordLimit: r.q.wordLimit,
      marks: r.q.marks,
      suggestedMinutes: r.q.suggestedMinutes,
      isImportant: r.q.isImportant,
      paper: paperOf(r),
      pyqQuestionNo: r.q.pyqQuestionNo,
    }));
    return {
      type,
      guides: guides.map((g) => ({
        id: g.id,
        title: g.title,
        contentMd: g.contentMd,
        minutes: Math.max(1, Math.round(g.contentMd.split(/\s+/).length / 200)),
      })),
      questions,
    };
  },
  ["descriptive-type"],
  cacheOpts,
);

export const getGuide = unstable_cache(
  async (guideId: string) => {
    if (!isDbConfigured) return null;
    const [row] = await getDb()
      .select({
        id: s.writingGuides.id,
        title: s.writingGuides.title,
        contentMd: s.writingGuides.contentMd,
        updatedAt: s.writingGuides.updatedAt,
        typeSlug: s.topics.slug,
        typeTitle: s.topics.title,
      })
      .from(s.writingGuides)
      .innerJoin(s.topics, eq(s.topics.id, s.writingGuides.topicId))
      .where(and(eq(s.writingGuides.id, guideId), eq(s.writingGuides.isPublished, true), eq(s.topics.isPublished, true)));
    return row ?? null;
  },
  ["descriptive-guide"],
  cacheOpts,
);

export type DescriptiveQuestionView = {
  id: string;
  promptMd: string;
  passageMd: string;
  instructionsMd: string;
  wordLimit: number | null;
  marks: number;
  suggestedMinutes: number | null;
  isImportant: boolean;
  pyqQuestionNo: number | null;
  rubricSize: number;
  type: { slug: string; title: string };
  paper: PaperRef | null;
};

export const getDescriptiveQuestion = unstable_cache(
  async (id: string): Promise<DescriptiveQuestionView | null> => {
    if (!isDbConfigured) return null;
    const [r] = await getDb()
      .select({
        ...questionCols,
        rubricSize: sql<number>`jsonb_array_length(${s.descriptiveQuestions.rubric})`.mapWith(Number),
        typeSlug: s.topics.slug,
        typeTitle: s.topics.title,
      })
      .from(s.descriptiveQuestions)
      .innerJoin(s.topics, eq(s.topics.id, s.descriptiveQuestions.topicId))
      .leftJoin(s.pyqPapers, eq(s.pyqPapers.id, s.descriptiveQuestions.pyqPaperId))
      .leftJoin(s.bundles, eq(s.bundles.id, s.pyqPapers.bundleId))
      .where(and(eq(s.descriptiveQuestions.id, id), eq(s.descriptiveQuestions.isPublished, true), visiblePaper));
    if (!r) return null;
    return {
      ...r.q,
      rubricSize: r.rubricSize,
      type: { slug: r.typeSlug, title: r.typeTitle },
      paper: paperOf(r),
    };
  },
  ["descriptive-question"],
  cacheOpts,
);

/** Questions from a paid previous-year paper need its bundle; everything else is free. */
export async function canWrite(q: Pick<DescriptiveQuestionView, "paper">, userId: string | null) {
  if (!q.paper || q.paper.access === "free") return true;
  if (!userId || !q.paper.bundle) return false;
  return userHasBundle(userId, q.paper.bundle.id);
}

/** Model answer and rubric. Only after the student has submitted (callers check). Not cached. */
export async function getQuestionKey(questionId: string) {
  const [row] = await getDb()
    .select({ modelAnswerMd: s.descriptiveQuestions.modelAnswerMd, rubric: s.descriptiveQuestions.rubric })
    .from(s.descriptiveQuestions)
    .where(eq(s.descriptiveQuestions.id, questionId));
  return row ?? { modelAnswerMd: "", rubric: [] as RubricPoint[] };
}

/** Question + key for reviewing a submitted answer (works even if the question was unpublished since). */
export async function getQuestionForReview(questionId: string) {
  const [row] = await getDb()
    .select({
      id: s.descriptiveQuestions.id,
      promptMd: s.descriptiveQuestions.promptMd,
      passageMd: s.descriptiveQuestions.passageMd,
      wordLimit: s.descriptiveQuestions.wordLimit,
      marks: s.descriptiveQuestions.marks,
      modelAnswerMd: s.descriptiveQuestions.modelAnswerMd,
      rubric: s.descriptiveQuestions.rubric,
      isPublished: s.descriptiveQuestions.isPublished,
      typeSlug: s.topics.slug,
      typeTitle: s.topics.title,
    })
    .from(s.descriptiveQuestions)
    .innerJoin(s.topics, eq(s.topics.id, s.descriptiveQuestions.topicId))
    .where(eq(s.descriptiveQuestions.id, questionId));
  return row ?? null;
}

/** The student's open draft for a standalone question. */
export async function getDraft(userId: string, questionId: string) {
  const [row] = await getDb()
    .select({
      id: s.descriptiveAttempts.id,
      answerText: s.descriptiveAttempts.answerText,
      timeSpentSeconds: s.descriptiveAttempts.timeSpentSeconds,
      updatedAt: s.descriptiveAttempts.updatedAt,
    })
    .from(s.descriptiveAttempts)
    .where(
      and(
        eq(s.descriptiveAttempts.userId, userId),
        eq(s.descriptiveAttempts.descriptiveQuestionId, questionId),
        isNull(s.descriptiveAttempts.submittedAt),
        isNull(s.descriptiveAttempts.testAttemptId),
      ),
    );
  return row ?? null;
}

/** Earlier submitted answers to one question (standalone and in papers), newest first. */
export async function getAnswerHistory(userId: string, questionId: string) {
  return getDb()
    .select({
      id: s.descriptiveAttempts.id,
      wordCount: s.descriptiveAttempts.wordCount,
      selfScore: s.descriptiveAttempts.selfScore,
      submittedAt: s.descriptiveAttempts.submittedAt,
      testAttemptId: s.descriptiveAttempts.testAttemptId,
    })
    .from(s.descriptiveAttempts)
    .where(
      and(
        eq(s.descriptiveAttempts.userId, userId),
        eq(s.descriptiveAttempts.descriptiveQuestionId, questionId),
        isNotNull(s.descriptiveAttempts.submittedAt),
      ),
    )
    .orderBy(desc(s.descriptiveAttempts.submittedAt))
    .limit(20);
}

/** One submitted answer with its question, for the review page. Null unless it is the user's own. */
export async function getSubmittedAnswer(answerId: string, userId: string) {
  const [row] = await getDb()
    .select({ a: s.descriptiveAttempts })
    .from(s.descriptiveAttempts)
    .where(and(eq(s.descriptiveAttempts.id, answerId), eq(s.descriptiveAttempts.userId, userId)));
  if (!row?.a.submittedAt) return null;
  return row.a;
}

/** The account page's list of written answers. */
export async function getDescriptiveHistory(userId: string, limit = 20) {
  return getDb()
    .select({
      id: s.descriptiveAttempts.id,
      questionId: s.descriptiveAttempts.descriptiveQuestionId,
      promptMd: s.descriptiveQuestions.promptMd,
      marks: s.descriptiveQuestions.marks,
      typeTitle: s.topics.title,
      wordCount: s.descriptiveAttempts.wordCount,
      selfScore: s.descriptiveAttempts.selfScore,
      submittedAt: s.descriptiveAttempts.submittedAt,
      testAttemptId: s.descriptiveAttempts.testAttemptId,
    })
    .from(s.descriptiveAttempts)
    .innerJoin(s.descriptiveQuestions, eq(s.descriptiveQuestions.id, s.descriptiveAttempts.descriptiveQuestionId))
    .innerJoin(s.topics, eq(s.topics.id, s.descriptiveQuestions.topicId))
    .where(and(eq(s.descriptiveAttempts.userId, userId), isNotNull(s.descriptiveAttempts.submittedAt)))
    .orderBy(desc(s.descriptiveAttempts.submittedAt))
    .limit(limit);
}

// ── Timed descriptive paper ──────────────────────────────────────────────────

/** The paper's published questions in paper order, without model answers. */
export async function paperQuestionsForRun(paperId: string) {
  return getDb()
    .select({
      id: s.descriptiveQuestions.id,
      no: s.descriptiveQuestions.pyqQuestionNo,
      promptMd: s.descriptiveQuestions.promptMd,
      passageMd: s.descriptiveQuestions.passageMd,
      instructionsMd: s.descriptiveQuestions.instructionsMd,
      wordLimit: s.descriptiveQuestions.wordLimit,
      marks: s.descriptiveQuestions.marks,
      suggestedMinutes: s.descriptiveQuestions.suggestedMinutes,
      typeSlug: s.topics.slug,
      typeTitle: s.topics.title,
    })
    .from(s.descriptiveQuestions)
    .innerJoin(s.topics, eq(s.topics.id, s.descriptiveQuestions.topicId))
    .where(and(eq(s.descriptiveQuestions.pyqPaperId, paperId), eq(s.descriptiveQuestions.isPublished, true)))
    .orderBy(asc(s.descriptiveQuestions.pyqQuestionNo), asc(s.descriptiveQuestions.sortOrder));
}

/** The paper's timed test and the user's open attempt of it, if any. */
export async function getPaperTest(paperId: string, userId: string | null) {
  const db = getDb();
  const [test] = await db
    .select({ id: s.tests.id, durationMinutes: s.tests.durationMinutes, isPublished: s.tests.isPublished })
    .from(s.tests)
    .where(eq(s.tests.pyqPaperId, paperId));
  if (!test) return null;
  const [open] = userId
    ? await db
        .select({ id: s.attempts.id, expiresAt: s.attempts.expiresAt })
        .from(s.attempts)
        .where(and(eq(s.attempts.testId, test.id), eq(s.attempts.userId, userId), isNull(s.attempts.submittedAt)))
    : [];
  const past = userId
    ? await db
        .select({ id: s.attempts.id, submittedAt: s.attempts.submittedAt, score: s.attempts.score, maxScore: s.attempts.maxScore })
        .from(s.attempts)
        .where(and(eq(s.attempts.testId, test.id), eq(s.attempts.userId, userId), isNotNull(s.attempts.submittedAt)))
        .orderBy(desc(s.attempts.submittedAt))
        .limit(10)
    : [];
  return { test, open: open ?? null, past };
}

/** A paper attempt (open or submitted) of this user, with the paper it belongs to. */
export async function getPaperAttempt(attemptId: string, userId: string) {
  const [row] = await getDb()
    .select({
      id: s.attempts.id,
      startedAt: s.attempts.startedAt,
      expiresAt: s.attempts.expiresAt,
      submittedAt: s.attempts.submittedAt,
      score: s.attempts.score,
      maxScore: s.attempts.maxScore,
      unanswered: s.attempts.unanswered,
      paperId: s.pyqPapers.id,
      paperTitle: s.pyqPapers.title,
      paperYear: s.pyqPapers.year,
    })
    .from(s.attempts)
    .innerJoin(s.tests, eq(s.tests.id, s.attempts.testId))
    .innerJoin(s.pyqPapers, and(eq(s.pyqPapers.id, s.tests.pyqPaperId), eq(s.pyqPapers.paperType, "descriptive")))
    .where(and(eq(s.attempts.id, attemptId), eq(s.attempts.userId, userId)));
  return row ?? null;
}

/** Answer boxes saved in a paper attempt, by question id. */
export async function getPaperBoxes(attemptId: string) {
  const rows = await getDb()
    .select({
      id: s.descriptiveAttempts.id,
      questionId: s.descriptiveAttempts.descriptiveQuestionId,
      answerText: s.descriptiveAttempts.answerText,
      wordCount: s.descriptiveAttempts.wordCount,
      timeSpentSeconds: s.descriptiveAttempts.timeSpentSeconds,
      rubricChecks: s.descriptiveAttempts.rubricChecks,
      selfScore: s.descriptiveAttempts.selfScore,
    })
    .from(s.descriptiveAttempts)
    .where(eq(s.descriptiveAttempts.testAttemptId, attemptId));
  return new Map(rows.map((r) => [r.questionId, r]));
}

/** Is this attempt a descriptive paper attempt? (The objective results page sends those elsewhere.) */
export async function isDescriptiveAttempt(attemptId: string) {
  const [row] = await getDb()
    .select({ type: s.pyqPapers.paperType })
    .from(s.attempts)
    .innerJoin(s.tests, eq(s.tests.id, s.attempts.testId))
    .innerJoin(s.pyqPapers, eq(s.pyqPapers.id, s.tests.pyqPaperId))
    .where(eq(s.attempts.id, attemptId));
  return row?.type === "descriptive";
}
