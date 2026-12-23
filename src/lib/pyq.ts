import "server-only";

import { and, asc, count, desc, eq, inArray, sql } from "drizzle-orm";
import { unstable_cache } from "next/cache";
import { z } from "zod";
import { getDb, isDbConfigured, schema as s } from "@/db";
import { CONTENT_TAG } from "@/lib/content";
import { parsePaperSlug } from "@/lib/pyq-href";
import { features, siteConfig } from "@/lib/site";
import { userHasBundle } from "@/lib/tests";

/*
 * Previous-year papers: the list, the question browser and the analysis. Public reads are cached with the
 * content tag (admin edits and imports refresh it). Answers are never part of the cached data: they are
 * read per request, and only for someone who may see them.
 */

const cacheOpts = { tags: [CONTENT_TAG], revalidate: 3600 };

export type PaperSummary = {
  id: string;
  examSlug: string;
  year: number;
  type: "objective" | "descriptive";
  title: string;
  examDate: string | null;
  durationMinutes: number;
  marksPerQuestion: number;
  negativeMark: number;
  /** As printed, or computed from the questions. */
  totalMarks: number;
  questionCount: number;
  access: "free" | "bundle";
  bundle: PaperBundle | null;
  testId: string | null;
  sourceNote: string;
};

/** The bundle a paid paper sits in, with every published paper it unlocks (so one price is shown once). */
export type PaperBundle = {
  id: string;
  title: string;
  priceInr: number;
  compareAtInr: number | null;
  papers: { id: string; year: number; type: "objective" | "descriptive" }[];
};

/** What one purchase of the bundle unlocks, in words: "both 2022 papers", "3 papers", "this paper". */
export function bundleScope(bundle: Pick<PaperBundle, "papers">): string {
  const n = bundle.papers.length;
  if (n <= 1) return "this paper";
  const years = [...new Set(bundle.papers.map((p) => p.year))];
  if (n === 2) return years.length === 1 ? `both ${years[0]} papers` : "both papers";
  return years.length === 1 ? `all ${n} ${years[0]} papers` : `all ${n} papers`;
}

async function loadPapers(where?: ReturnType<typeof eq>): Promise<PaperSummary[]> {
  const db = getDb();
  const rows = await db
    .select({
      p: s.pyqPapers,
      examSlug: s.exams.slug,
      bundleId: s.bundles.id,
      bundleTitle: s.bundles.title,
      bundlePrice: s.bundles.priceInr,
      bundleCompareAt: s.bundles.compareAtInr,
      testId: s.tests.id,
    })
    .from(s.pyqPapers)
    .innerJoin(s.exams, eq(s.exams.id, s.pyqPapers.examId))
    .leftJoin(s.bundles, eq(s.bundles.id, s.pyqPapers.bundleId))
    .leftJoin(s.tests, and(eq(s.tests.pyqPaperId, s.pyqPapers.id), eq(s.tests.isPublished, true)))
    .where(and(eq(s.pyqPapers.isPublished, true), eq(s.exams.isActive, true), where))
    .orderBy(desc(s.pyqPapers.year), asc(s.pyqPapers.paperType));
  if (!rows.length) return [];
  const ids = rows.map((r) => r.p.id);
  const bundleIds = [...new Set(rows.map((r) => r.bundleId).filter((x): x is string => Boolean(x)))];
  const [mcq, desc_, bundled] = await Promise.all([
    db
      .select({ paperId: s.questions.pyqPaperId, n: count() })
      .from(s.questions)
      .where(
        and(
          inArray(s.questions.pyqPaperId, ids),
          eq(s.questions.isPublished, true),
          eq(s.questions.isVerified, true),
        ),
      )
      .groupBy(s.questions.pyqPaperId),
    db
      .select({
        paperId: s.descriptiveQuestions.pyqPaperId,
        n: count(),
        marks: sql<number>`coalesce(sum(${s.descriptiveQuestions.marks}), 0)`.mapWith(Number),
      })
      .from(s.descriptiveQuestions)
      .where(
        and(
          inArray(s.descriptiveQuestions.pyqPaperId, ids),
          eq(s.descriptiveQuestions.isPublished, true),
        ),
      )
      .groupBy(s.descriptiveQuestions.pyqPaperId),
    // Every published paper in these bundles, even when `where` loads just one paper.
    bundleIds.length
      ? db
          .select({
            bundleId: s.pyqPapers.bundleId,
            id: s.pyqPapers.id,
            year: s.pyqPapers.year,
            type: s.pyqPapers.paperType,
          })
          .from(s.pyqPapers)
          .where(
            and(
              inArray(s.pyqPapers.bundleId, bundleIds),
              eq(s.pyqPapers.access, "bundle"),
              eq(s.pyqPapers.isPublished, true),
            ),
          )
          .orderBy(desc(s.pyqPapers.year), asc(s.pyqPapers.paperType))
      : [],
  ]);
  const mcqBy = new Map(mcq.map((r) => [r.paperId, Number(r.n)]));
  const descBy = new Map(desc_.map((r) => [r.paperId, r]));
  const papersBy = new Map<string, PaperBundle["papers"]>();
  for (const b of bundled) {
    if (!b.bundleId) continue;
    const list = papersBy.get(b.bundleId) ?? [];
    list.push({ id: b.id, year: b.year, type: b.type });
    papersBy.set(b.bundleId, list);
  }
  return rows.map(({ p, examSlug, bundleId, bundleTitle, bundlePrice, bundleCompareAt, testId }) => {
    const questionCount =
      p.paperType === "objective" ? (mcqBy.get(p.id) ?? 0) : (descBy.get(p.id)?.n ?? 0);
    const computed =
      p.paperType === "objective"
        ? questionCount * p.marksPerQuestion
        : (descBy.get(p.id)?.marks ?? 0);
    return {
      id: p.id,
      examSlug,
      year: p.year,
      type: p.paperType,
      title: p.title,
      examDate: p.examDate,
      durationMinutes: p.durationMinutes,
      marksPerQuestion: p.marksPerQuestion,
      negativeMark: p.negativeMark,
      totalMarks: p.totalMarks ?? computed,
      questionCount: Number(questionCount),
      access: p.access,
      bundle:
        p.access === "bundle" && bundleId
          ? {
              id: bundleId,
              title: bundleTitle!,
              priceInr: bundlePrice!,
              compareAtInr: bundleCompareAt,
              papers: papersBy.get(bundleId) ?? [],
            }
          : null,
      testId,
      sourceNote: p.sourceNote,
    };
  });
}

/** Published papers, newest year first. */
export const getPyqPapers = unstable_cache(
  async (): Promise<PaperSummary[]> => (isDbConfigured ? loadPapers() : []),
  // v2: bundle carries compareAtInr and papers; the new key keeps old cached entries from being read.
  ["pyq-papers-v2"],
  cacheOpts,
);

/**
 * The paper a /pyq/[paper] address names: its slug (2022-objective) or, from links made before slugs, its id.
 * legacyId: the caller should redirect to the slug address. A slug matches within the default exam first.
 */
export async function resolvePaperParam(param: string): Promise<{ id: string; legacyId: boolean } | null> {
  if (z.uuid().safeParse(param).success) return { id: param, legacyId: true };
  const ref = parsePaperSlug(param);
  if (!ref) return null;
  const matches = (await getPyqPapers()).filter((p) => p.year === ref.year && p.type === ref.type);
  const paper = matches.find((p) => p.examSlug === siteConfig.defaultExamSlug) ?? matches[0];
  return paper ? { id: paper.id, legacyId: false } : null;
}

export type PaperYear = {
  year: number;
  objective: PaperSummary | null;
  descriptive: PaperSummary | null;
};

export function groupByYear(papers: PaperSummary[]): PaperYear[] {
  const years = new Map<number, PaperYear>();
  for (const p of papers) {
    const y = years.get(p.year) ?? { year: p.year, objective: null, descriptive: null };
    y[p.type] = p;
    years.set(p.year, y);
  }
  return [...years.values()].sort((a, b) => b.year - a.year);
}

export type BrowseQuestion = {
  id: string;
  no: number;
  text: string;
  options: [string, string, string, string];
  isOutdated: boolean;
  difficulty: "easy" | "medium" | "hard" | null;
  topic: { slug: string; title: string; isPublished: boolean };
  subject: { id: string; name: string; marks: number | null };
};
export type BrowseDescriptive = {
  id: string;
  no: number | null;
  promptMd: string;
  passageMd: string;
  instructionsMd: string;
  wordLimit: number | null;
  marks: number;
  suggestedMinutes: number | null;
  writingType: { slug: string; title: string };
};
export type PaperDetail = PaperSummary & {
  questions: BrowseQuestion[];
  descriptive: BrowseDescriptive[];
};

/** One published paper with its questions, without answers. */
export const getPyqPaper = unstable_cache(
  async (paperId: string): Promise<PaperDetail | null> => {
    if (!isDbConfigured) return null;
    const [paper] = await loadPapers(eq(s.pyqPapers.id, paperId));
    if (!paper) return null;
    const db = getDb();
    if (paper.type === "objective") {
      const rows = await db
        .select({
          id: s.questions.id,
          no: s.questions.pyqQuestionNo,
          text: s.questions.questionText,
          a: s.questions.optionA,
          b: s.questions.optionB,
          c: s.questions.optionC,
          d: s.questions.optionD,
          isOutdated: s.questions.isOutdated,
          difficulty: s.questions.difficulty,
          topicSlug: s.topics.slug,
          topicTitle: s.topics.title,
          topicPublished: s.topics.isPublished,
          subjectId: s.subjects.id,
          subjectName: s.subjects.name,
          subjectMarks: s.subjects.marks,
        })
        .from(s.questions)
        .innerJoin(s.topics, eq(s.topics.id, s.questions.topicId))
        .innerJoin(s.subjects, eq(s.subjects.id, s.topics.subjectId))
        .where(
          and(
            eq(s.questions.pyqPaperId, paperId),
            eq(s.questions.isPublished, true),
            eq(s.questions.isVerified, true),
          ),
        )
        .orderBy(asc(s.questions.pyqQuestionNo), asc(s.questions.createdAt));
      return {
        ...paper,
        descriptive: [],
        questions: rows.map((r, i) => ({
          id: r.id,
          no: r.no ?? i + 1,
          text: r.text,
          options: [r.a, r.b, r.c, r.d],
          isOutdated: r.isOutdated,
          difficulty: r.difficulty,
          topic: { slug: r.topicSlug, title: r.topicTitle, isPublished: r.topicPublished },
          subject: { id: r.subjectId, name: r.subjectName, marks: r.subjectMarks },
        })),
      };
    }
    const rows = await db
      .select({ q: s.descriptiveQuestions, typeSlug: s.topics.slug, typeTitle: s.topics.title })
      .from(s.descriptiveQuestions)
      .innerJoin(s.topics, eq(s.topics.id, s.descriptiveQuestions.topicId))
      .where(
        and(
          eq(s.descriptiveQuestions.pyqPaperId, paperId),
          eq(s.descriptiveQuestions.isPublished, true),
        ),
      )
      .orderBy(asc(s.descriptiveQuestions.pyqQuestionNo), asc(s.descriptiveQuestions.sortOrder));
    return {
      ...paper,
      questions: [],
      descriptive: rows.map(({ q, typeSlug, typeTitle }) => ({
        id: q.id,
        no: q.pyqQuestionNo,
        promptMd: q.promptMd,
        passageMd: q.passageMd,
        instructionsMd: q.instructionsMd,
        wordLimit: q.wordLimit,
        marks: q.marks,
        suggestedMinutes: q.suggestedMinutes,
        writingType: { slug: typeSlug, title: typeTitle },
      })),
    };
  },
  ["pyq-paper-v2"],
  cacheOpts,
);

/** May this user (or a visitor) see the paper's answers? Free papers: everyone. */
export async function canSeePaperAnswers(
  paper: Pick<PaperSummary, "access" | "bundle">,
  userId: string | null,
) {
  if (paper.access === "free") return true;
  if (!userId || !paper.bundle) return false;
  return userHasBundle(userId, paper.bundle.id);
}

/** On a paid paper, visitors without the pack still get the answers to this many opening questions, as a sample. */
export const FREE_ANSWER_PREVIEW = 5;

/**
 * Answer key for an objective paper. Call only after canSeePaperAnswers, or with `onlyIds` (the free
 * preview) for anyone: then only those questions' answers are read. Not cached.
 */
export async function getPaperAnswers(paperId: string, onlyIds?: string[]) {
  const rows = await getDb()
    .select({
      id: s.questions.id,
      correct: s.questions.correctOption,
      explanationMd: s.questions.explanationMd,
    })
    .from(s.questions)
    .where(
      and(
        eq(s.questions.pyqPaperId, paperId),
        eq(s.questions.isPublished, true),
        eq(s.questions.isVerified, true),
        onlyIds ? inArray(s.questions.id, onlyIds) : undefined,
      ),
    );
  return new Map(rows.map((r) => [r.id, r]));
}

/** Model answers and rubrics for a descriptive paper. Call only after canSeePaperAnswers. Not cached. */
export async function getPaperModelAnswers(paperId: string) {
  const rows = await getDb()
    .select({
      id: s.descriptiveQuestions.id,
      modelAnswerMd: s.descriptiveQuestions.modelAnswerMd,
      rubric: s.descriptiveQuestions.rubric,
    })
    .from(s.descriptiveQuestions)
    .where(
      and(
        eq(s.descriptiveQuestions.pyqPaperId, paperId),
        eq(s.descriptiveQuestions.isPublished, true),
      ),
    );
  return new Map(rows.map((r) => [r.id, r]));
}

// ── Analysis ──────────────────────────────────────────────────────────────────
export type AnalysisTopic = {
  id: string;
  slug: string;
  title: string;
  href: string | null;
  subjectId: string;
  isStaticGk: boolean;
  /** year → questions / % of that year's paper */
  counts: Record<number, number>;
  pct: Record<number, number>;
  total: number;
  /** Mean % across all analysed years (0 for a year it wasn't asked). */
  avgPct: number;
  yearsAsked: number;
};
export type PyqAnalysis = {
  examSlug: string;
  years: { year: number; paperId: string; total: number }[];
  subjects: {
    id: string;
    name: string;
    marks: number | null;
    counts: Record<number, number>;
    avgPct: number;
  }[];
  topics: AnalysisTopic[];
  /** Questions from static-GK topics vs current-affairs topics. */
  share: { year: number; staticGk: number; currentAffairs: number; total: number }[];
};

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Topic × year shares across all published objective papers of the exam (or of one paper). */
export const getPyqAnalysis = unstable_cache(
  async (
    examSlug: string = siteConfig.defaultExamSlug,
    paperId?: string,
  ): Promise<PyqAnalysis | null> => {
    if (!isDbConfigured) return null;
    const db = getDb();
    const [exam] = await db
      .select({ id: s.exams.id })
      .from(s.exams)
      .where(eq(s.exams.slug, examSlug));
    if (!exam) return null;
    const stats = await db.execute<{
      year: number;
      paper_id: string;
      subject_id: string;
      topic_id: string;
      question_count: number;
      total_in_paper: number;
    }>(sql`select year, paper_id, subject_id, topic_id, question_count, total_in_paper
           from pyq_topic_stats
           where exam_id = ${exam.id} ${paperId ? sql`and paper_id = ${paperId}` : sql``}`);
    const rows = [...stats];
    if (!rows.length) return { examSlug, years: [], subjects: [], topics: [], share: [] };

    const yearMap = new Map<number, { year: number; paperId: string; total: number }>();
    for (const r of rows)
      yearMap.set(r.year, { year: r.year, paperId: r.paper_id, total: r.total_in_paper });
    const years = [...yearMap.values()].sort((a, b) => b.year - a.year);
    const nYears = years.length;

    const topicIds = [...new Set(rows.map((r) => r.topic_id))];
    const subjectIds = [...new Set(rows.map((r) => r.subject_id))];
    const [topicRows, subjectRows] = await Promise.all([
      db
        .select({
          id: s.topics.id,
          slug: s.topics.slug,
          title: s.topics.title,
          isPublished: s.topics.isPublished,
          isStaticGk: s.topics.isStaticGk,
          subjectId: s.topics.subjectId,
        })
        .from(s.topics)
        .where(inArray(s.topics.id, topicIds)),
      db
        .select({
          id: s.subjects.id,
          name: s.subjects.name,
          marks: s.subjects.marks,
          sortOrder: s.subjects.sortOrder,
        })
        .from(s.subjects)
        .where(inArray(s.subjects.id, subjectIds))
        .orderBy(asc(s.subjects.sortOrder)),
    ]);

    const topics: AnalysisTopic[] = topicRows.map((t) => {
      const counts: Record<number, number> = {};
      const pct: Record<number, number> = {};
      for (const r of rows) {
        if (r.topic_id !== t.id) continue;
        counts[r.year] = (counts[r.year] ?? 0) + r.question_count;
      }
      let sumPct = 0;
      for (const y of years) {
        const c = counts[y.year] ?? 0;
        pct[y.year] = y.total ? round1((c / y.total) * 100) : 0;
        sumPct += y.total ? (c / y.total) * 100 : 0;
      }
      return {
        id: t.id,
        slug: t.slug,
        title: t.title,
        // Topic pages are switched off while study notes are (see features in lib/site).
        href: features.syllabus && t.isPublished ? `/exams/${examSlug}/${t.slug}` : null,
        subjectId: t.subjectId,
        isStaticGk: t.isStaticGk,
        counts,
        pct,
        total: Object.values(counts).reduce((a, b) => a + b, 0),
        avgPct: round1(sumPct / nYears),
        yearsAsked: Object.keys(counts).length,
      };
    });
    topics.sort(
      (a, b) => b.avgPct - a.avgPct || b.total - a.total || a.title.localeCompare(b.title),
    );

    const subjects = subjectRows.map((sub) => {
      const counts: Record<number, number> = {};
      let sumPct = 0;
      for (const y of years) {
        const c = rows
          .filter((r) => r.subject_id === sub.id && r.year === y.year)
          .reduce((a, r) => a + r.question_count, 0);
        counts[y.year] = c;
        sumPct += y.total ? (c / y.total) * 100 : 0;
      }
      return {
        id: sub.id,
        name: sub.name,
        marks: sub.marks,
        counts,
        avgPct: round1(sumPct / nYears),
      };
    });

    const staticById = new Map(topicRows.map((t) => [t.id, t.isStaticGk]));
    const share = years.map((y) => {
      const inYear = rows.filter((r) => r.year === y.year);
      const ca = inYear
        .filter((r) => staticById.get(r.topic_id) === false)
        .reduce((a, r) => a + r.question_count, 0);
      return { year: y.year, staticGk: y.total - ca, currentAffairs: ca, total: y.total };
    });

    return { examSlug, years, subjects, topics, share };
  },
  ["pyq-analysis"],
  cacheOpts,
);

/** For the topic page: "averaged X% of the paper" and the years it was asked. */
export async function getTopicPyqSummary(
  topicSlug: string,
  examSlug: string = siteConfig.defaultExamSlug,
) {
  const analysis = await getPyqAnalysis(examSlug);
  if (!analysis || !analysis.years.length) return null;
  const t = analysis.topics.find((x) => x.slug === topicSlug);
  return {
    papers: analysis.years.length,
    avgPct: t?.avgPct ?? 0,
    years: analysis.years.filter((y) => (t?.counts[y.year] ?? 0) > 0).map((y) => y.year),
  };
}
