import "server-only";

import { and, asc, count, desc, eq, inArray, isNotNull } from "drizzle-orm";
import { getDb, schema as s } from "@/db";

/** Writing types: topics under descriptive sections, with their counts. */
export async function writingTypeRows() {
  const db = getDb();
  const types = await db
    .select({
      id: s.topics.id,
      slug: s.topics.slug,
      title: s.topics.title,
      isPublished: s.topics.isPublished,
      subjectId: s.subjects.id,
      subjectName: s.subjects.name,
      examName: s.exams.name,
    })
    .from(s.topics)
    .innerJoin(s.subjects, eq(s.subjects.id, s.topics.subjectId))
    .innerJoin(s.exams, eq(s.exams.id, s.subjects.examId))
    .where(eq(s.subjects.kind, "descriptive"))
    .orderBy(asc(s.exams.name), asc(s.subjects.sortOrder), asc(s.topics.sortOrder), asc(s.topics.title));
  if (!types.length) return [];
  const ids = types.map((t) => t.id);
  const [g, q] = await Promise.all([
    db.select({ id: s.writingGuides.topicId, n: count() }).from(s.writingGuides).where(inArray(s.writingGuides.topicId, ids)).groupBy(s.writingGuides.topicId),
    db
      .select({ id: s.descriptiveQuestions.topicId, n: count() })
      .from(s.descriptiveQuestions)
      .where(inArray(s.descriptiveQuestions.topicId, ids))
      .groupBy(s.descriptiveQuestions.topicId),
  ]);
  const gm = new Map(g.map((r) => [r.id, Number(r.n)]));
  const qm = new Map(q.map((r) => [r.id, Number(r.n)]));
  return types.map((t) => ({ ...t, guides: gm.get(t.id) ?? 0, questions: qm.get(t.id) ?? 0 }));
}

/** Descriptive sections (for "Add writing type"). */
export async function descriptiveSubjects() {
  return getDb()
    .select({ id: s.subjects.id, name: s.subjects.name, examName: s.exams.name })
    .from(s.subjects)
    .innerJoin(s.exams, eq(s.exams.id, s.subjects.examId))
    .where(eq(s.subjects.kind, "descriptive"))
    .orderBy(asc(s.exams.name), asc(s.subjects.sortOrder));
}

export async function guidesOfType(topicId: string) {
  return getDb()
    .select({
      id: s.writingGuides.id,
      title: s.writingGuides.title,
      isPublished: s.writingGuides.isPublished,
      sortOrder: s.writingGuides.sortOrder,
      updatedAt: s.writingGuides.updatedAt,
    })
    .from(s.writingGuides)
    .where(eq(s.writingGuides.topicId, topicId))
    .orderBy(asc(s.writingGuides.sortOrder), asc(s.writingGuides.createdAt));
}

export async function questionsOfType(topicId: string) {
  const db = getDb();
  const rows = await db
    .select({
      id: s.descriptiveQuestions.id,
      promptMd: s.descriptiveQuestions.promptMd,
      marks: s.descriptiveQuestions.marks,
      wordLimit: s.descriptiveQuestions.wordLimit,
      isImportant: s.descriptiveQuestions.isImportant,
      isPublished: s.descriptiveQuestions.isPublished,
      hasModel: s.descriptiveQuestions.modelAnswerMd,
      rubric: s.descriptiveQuestions.rubric,
      paperYear: s.pyqPapers.year,
      pyqQuestionNo: s.descriptiveQuestions.pyqQuestionNo,
    })
    .from(s.descriptiveQuestions)
    .leftJoin(s.pyqPapers, eq(s.pyqPapers.id, s.descriptiveQuestions.pyqPaperId))
    .where(eq(s.descriptiveQuestions.topicId, topicId))
    .orderBy(desc(s.descriptiveQuestions.isImportant), asc(s.descriptiveQuestions.sortOrder), desc(s.pyqPapers.year), asc(s.descriptiveQuestions.createdAt));
  const ids = rows.map((r) => r.id);
  const answers = ids.length
    ? await db
        .select({ id: s.descriptiveAttempts.descriptiveQuestionId, n: count() })
        .from(s.descriptiveAttempts)
        .where(and(inArray(s.descriptiveAttempts.descriptiveQuestionId, ids), isNotNull(s.descriptiveAttempts.submittedAt)))
        .groupBy(s.descriptiveAttempts.descriptiveQuestionId)
    : [];
  const am = new Map(answers.map((a) => [a.id, Number(a.n)]));
  return rows.map(({ hasModel, rubric, ...r }) => ({
    ...r,
    hasModel: hasModel.trim().length > 0,
    rubricPoints: rubric.length,
    answers: am.get(r.id) ?? 0,
  }));
}

export async function writingTypeOptions() {
  const rows = await writingTypeRows();
  return rows.map((t) => ({ value: t.id, label: `${t.title}${t.isPublished ? "" : " (hidden)"}`, slug: t.slug }));
}

export async function descriptivePaperOptions() {
  const rows = await getDb()
    .select({ id: s.pyqPapers.id, year: s.pyqPapers.year, title: s.pyqPapers.title })
    .from(s.pyqPapers)
    .where(eq(s.pyqPapers.paperType, "descriptive"))
    .orderBy(desc(s.pyqPapers.year));
  return rows.map((r) => ({ value: r.id, label: `${r.year} · ${r.title}`, year: r.year }));
}

export async function guideForEdit(id: string) {
  const [row] = await getDb().select().from(s.writingGuides).where(eq(s.writingGuides.id, id));
  return row ?? null;
}

export async function descriptiveQuestionForEdit(id: string) {
  const [row] = await getDb().select().from(s.descriptiveQuestions).where(eq(s.descriptiveQuestions.id, id));
  return row ?? null;
}

/** Next free question number in a paper. */
export async function nextPaperQuestionNo(paperId: string) {
  const rows = await getDb()
    .select({ no: s.descriptiveQuestions.pyqQuestionNo })
    .from(s.descriptiveQuestions)
    .where(eq(s.descriptiveQuestions.pyqPaperId, paperId));
  return rows.reduce((m, r) => Math.max(m, r.no ?? 0), 0) + 1;
}
