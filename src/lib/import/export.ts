import "server-only";

import { and, asc, eq, isNotNull, isNull, type SQL } from "drizzle-orm";
import { getDb, schema as s } from "@/db";
import type { DescriptiveFile, ExportType, PyqFile, QuestionsFile, SyllabusFile, TopicsFile } from "@/lib/import/schemas";
import { slugify } from "@/lib/utils";

/*
 * Export in exactly the import format, so an export is also a backup that re-imports cleanly
 * (and a quick way to bulk-edit: export → edit in a text editor → import again).
 */

export type ExportParams = {
  exam: string;
  /** questions / topics: limit to one subject (slug). */
  subject?: string;
  /** questions: limit to one topic (slug). descriptive: limit to one writing type. */
  topic?: string;
  /** pyq / descriptive: the paper id. */
  paper?: string;
};

export class ExportError extends Error {}

const clean = <T extends Record<string, unknown>>(o: T) =>
  Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null && v !== undefined && v !== "")) as T;

async function examBySlug(slug: string) {
  const [exam] = await getDb().select({ id: s.exams.id, slug: s.exams.slug }).from(s.exams).where(eq(s.exams.slug, slug));
  if (!exam) throw new ExportError(`Unknown exam "${slug}".`);
  return exam;
}

async function bundleSlug(bundleId: string | null) {
  if (!bundleId) return undefined;
  const [b] = await getDb().select({ title: s.bundles.title }).from(s.bundles).where(eq(s.bundles.id, bundleId));
  return b ? slugify(b.title) : undefined;
}

const mcq = (q: typeof s.questions.$inferSelect, subject: string, topic: string) =>
  clean({
    subject,
    topic,
    question: q.questionText,
    options: [q.optionA, q.optionB, q.optionC, q.optionD],
    answer: q.correctOption.toUpperCase(),
    explanation: q.explanationMd,
    difficulty: q.difficulty,
    important: q.isImportant || undefined,
    outdated: q.isOutdated || undefined,
  });

async function exportQuestions(p: ExportParams): Promise<QuestionsFile> {
  const exam = await examBySlug(p.exam);
  // Questions that belong to a PYQ paper are exported with their paper (type "pyq").
  const where: SQL[] = [eq(s.subjects.examId, exam.id), isNull(s.questions.pyqPaperId), eq(s.subjects.kind, "objective")];
  if (p.subject) where.push(eq(s.subjects.slug, p.subject));
  if (p.topic) where.push(eq(s.topics.slug, p.topic));
  const rows = await getDb()
    .select({ q: s.questions, subject: s.subjects.slug, topic: s.topics.slug })
    .from(s.questions)
    .innerJoin(s.topics, eq(s.topics.id, s.questions.topicId))
    .innerJoin(s.subjects, eq(s.subjects.id, s.topics.subjectId))
    .where(and(...where))
    .orderBy(asc(s.subjects.sortOrder), asc(s.topics.sortOrder), asc(s.questions.createdAt), asc(s.questions.id));
  if (!rows.length) throw new ExportError("No questions match.");
  return {
    exam: exam.slug,
    questions: rows.map((r) => ({
      ...mcq(r.q, r.subject, r.topic),
      source: r.q.source,
      ...(r.q.pyqYear ? { pyq_year: r.q.pyqYear } : {}),
    })) as QuestionsFile["questions"],
  };
}

async function paperFor(p: ExportParams, type: "objective" | "descriptive") {
  if (!p.paper) throw new ExportError("Choose a paper.");
  const [paper] = await getDb()
    .select({ paper: s.pyqPapers, exam: s.exams.slug })
    .from(s.pyqPapers)
    .innerJoin(s.exams, eq(s.exams.id, s.pyqPapers.examId))
    .where(eq(s.pyqPapers.id, p.paper));
  if (!paper || paper.paper.paperType !== type) throw new ExportError("Paper not found.");
  const x = paper.paper;
  const base = clean({
    year: x.year,
    title: x.title,
    exam_date: x.examDate,
    duration_minutes: x.durationMinutes,
    total_marks: x.totalMarks,
    access: x.access,
    bundle: await bundleSlug(x.bundleId),
    source_note: x.sourceNote,
    published: x.isPublished,
  });
  return { exam: paper.exam, paper: x, base };
}

async function exportPyq(p: ExportParams): Promise<PyqFile> {
  const { exam, paper, base } = await paperFor(p, "objective");
  const rows = await getDb()
    .select({ q: s.questions, subject: s.subjects.slug, topic: s.topics.slug })
    .from(s.questions)
    .innerJoin(s.topics, eq(s.topics.id, s.questions.topicId))
    .innerJoin(s.subjects, eq(s.subjects.id, s.topics.subjectId))
    .where(and(eq(s.questions.pyqPaperId, paper.id), isNotNull(s.questions.pyqQuestionNo)))
    .orderBy(asc(s.questions.pyqQuestionNo));
  return {
    exam,
    paper: {
      ...(base as Omit<PyqFile["paper"], "type">),
      type: "objective",
      marks_per_question: paper.marksPerQuestion,
      negative_mark: paper.negativeMark,
    },
    questions: rows.map((r) => ({ no: r.q.pyqQuestionNo!, ...mcq(r.q, r.subject, r.topic) })) as PyqFile["questions"],
  };
}

async function exportDescriptive(p: ExportParams): Promise<DescriptiveFile> {
  let exam: string;
  let paperBlock: DescriptiveFile["paper"] = undefined;
  const where: SQL[] = [];
  if (p.paper) {
    const found = await paperFor(p, "descriptive");
    exam = found.exam;
    paperBlock = { ...(found.base as Omit<NonNullable<DescriptiveFile["paper"]>, "type">), type: "descriptive" };
    where.push(eq(s.descriptiveQuestions.pyqPaperId, found.paper.id));
  } else {
    const e = await examBySlug(p.exam);
    exam = e.slug;
    where.push(eq(s.descriptiveQuestions.examId, e.id), isNull(s.descriptiveQuestions.pyqPaperId));
    if (p.topic) where.push(eq(s.topics.slug, p.topic));
  }
  const rows = await getDb()
    .select({ q: s.descriptiveQuestions, type: s.topics.slug })
    .from(s.descriptiveQuestions)
    .innerJoin(s.topics, eq(s.topics.id, s.descriptiveQuestions.topicId))
    .where(and(...where))
    .orderBy(asc(s.descriptiveQuestions.pyqQuestionNo), asc(s.topics.sortOrder), asc(s.descriptiveQuestions.sortOrder));
  if (!rows.length && !p.paper) throw new ExportError("No descriptive questions match.");
  return {
    exam,
    ...(paperBlock ? { paper: paperBlock } : {}),
    questions: rows.map(({ q, type }) =>
      clean({
        no: q.pyqQuestionNo,
        writing_type: type,
        prompt: q.promptMd,
        passage: q.passageMd,
        instructions: q.instructionsMd,
        word_limit: q.wordLimit,
        marks: q.marks,
        suggested_minutes: q.suggestedMinutes,
        model_answer: q.modelAnswerMd,
        rubric: q.rubric.length ? q.rubric : undefined,
        important: q.isImportant || undefined,
        published: q.isPublished,
      }),
    ) as DescriptiveFile["questions"],
  };
}

async function exportTopics(p: ExportParams): Promise<TopicsFile> {
  const exam = await examBySlug(p.exam);
  const where: SQL[] = [eq(s.subjects.examId, exam.id)];
  if (p.subject) where.push(eq(s.subjects.slug, p.subject));
  const rows = await getDb()
    .select({ t: s.topics, subject: s.subjects.slug })
    .from(s.topics)
    .innerJoin(s.subjects, eq(s.subjects.id, s.topics.subjectId))
    .where(and(...where))
    .orderBy(asc(s.subjects.sortOrder), asc(s.topics.sortOrder));
  if (!rows.length) throw new ExportError("No topics match.");
  const slugById = new Map(rows.map(({ t }) => [t.id, t.slug]));
  // Parents before their subtopics, so the file re-imports in one go.
  rows.sort((a, b) => Number(Boolean(a.t.parentId)) - Number(Boolean(b.t.parentId)));
  return {
    exam: exam.slug,
    topics: rows.map(({ t, subject }) => ({
      subject,
      ...(t.parentId && slugById.get(t.parentId) ? { parent: slugById.get(t.parentId) } : {}),
      slug: t.slug,
      title: t.title,
      content_md: t.contentMd,
      ...(t.weightageNote ? { weightage_note: t.weightageNote } : {}),
      is_static_gk: t.isStaticGk,
      order: t.sortOrder,
      published: t.isPublished,
    })),
  };
}

async function exportSyllabus(p: ExportParams): Promise<SyllabusFile> {
  const exam = await examBySlug(p.exam);
  const db = getDb();
  const [subjects, topics] = await Promise.all([
    db.select().from(s.subjects).where(eq(s.subjects.examId, exam.id)).orderBy(asc(s.subjects.sortOrder)),
    db
      .select({ t: s.topics })
      .from(s.topics)
      .innerJoin(s.subjects, eq(s.subjects.id, s.topics.subjectId))
      .where(eq(s.subjects.examId, exam.id))
      .orderBy(asc(s.topics.sortOrder), asc(s.topics.title)),
  ]);
  const node = (t: typeof s.topics.$inferSelect) => ({
    slug: t.slug,
    title: t.title,
    ...(t.contentMd ? { content_md: t.contentMd } : {}),
    ...(t.weightageNote ? { weightage_note: t.weightageNote } : {}),
    ...(t.isStaticGk ? {} : { is_static_gk: false }),
    published: t.isPublished,
  });
  return {
    exam: exam.slug,
    subjects: subjects
      .filter((x) => !p.subject || x.slug === p.subject)
      .map((x) => ({
        slug: x.slug,
        name: x.name,
        kind: x.kind,
        ...(x.marks !== null ? { marks: x.marks } : {}),
        topics: topics
          .filter(({ t }) => t.subjectId === x.id && !t.parentId)
          .map(({ t }) => {
            const subs = topics.filter(({ t: c }) => c.parentId === t.id).map(({ t: c }) => node(c));
            return { ...node(t), ...(subs.length ? { subtopics: subs } : {}) };
          }),
      })),
  };
}

export async function buildExport(type: ExportType, params: ExportParams): Promise<{ data: unknown; filename: string }> {
  const stamp = new Date().toISOString().slice(0, 10);
  if (type === "syllabus") {
    const data = await exportSyllabus(params);
    return { data, filename: `syllabus-${params.subject ?? params.exam}-${stamp}.json` };
  }
  if (type === "questions") {
    const data = await exportQuestions(params);
    return { data, filename: `questions-${params.topic ?? params.subject ?? params.exam}-${stamp}.json` };
  }
  if (type === "pyq") {
    const data = await exportPyq(params);
    return { data, filename: `pyq-${data.paper.year}-objective.json` };
  }
  if (type === "descriptive") {
    const data = await exportDescriptive(params);
    return { data, filename: data.paper ? `pyq-${data.paper.year}-descriptive.json` : `descriptive-${params.topic ?? "all"}-${stamp}.json` };
  }
  const data = await exportTopics(params);
  return { data, filename: `topics-${params.subject ?? params.exam}-${stamp}.json` };
}

/** Options for the export controls on the import page. */
export async function exportChoices() {
  const db = getDb();
  const [exams, subjects, topics, papers] = await Promise.all([
    db.select({ id: s.exams.id, slug: s.exams.slug, name: s.exams.name }).from(s.exams).orderBy(asc(s.exams.name)),
    db
      .select({ id: s.subjects.id, examId: s.subjects.examId, slug: s.subjects.slug, name: s.subjects.name, kind: s.subjects.kind })
      .from(s.subjects)
      .orderBy(asc(s.subjects.sortOrder)),
    db
      .select({ id: s.topics.id, slug: s.topics.slug, title: s.topics.title, subjectId: s.topics.subjectId, parentId: s.topics.parentId })
      .from(s.topics)
      .orderBy(asc(s.topics.sortOrder)),
    db
      .select({ id: s.pyqPapers.id, examId: s.pyqPapers.examId, title: s.pyqPapers.title, year: s.pyqPapers.year, type: s.pyqPapers.paperType })
      .from(s.pyqPapers)
      .orderBy(asc(s.pyqPapers.year)),
  ]);
  return {
    exams: exams.map((e) => ({
      slug: e.slug,
      name: e.name,
      subjects: subjects
        .filter((x) => x.examId === e.id)
        .map((x) => ({
          slug: x.slug,
          name: x.name,
          kind: x.kind,
          topics: topics
            .filter((t) => t.subjectId === x.id)
            .map((t) => ({ slug: t.slug, title: t.title, parent: t.parentId ? (topics.find((p) => p.id === t.parentId)?.slug ?? null) : null })),
        })),
      papers: papers
        .filter((p) => p.examId === e.id)
        .reverse()
        .map((p) => ({ id: p.id, title: `${p.year} · ${p.title}`, type: p.type })),
    })),
  };
}

export type ExportChoices = Awaited<ReturnType<typeof exportChoices>>;
