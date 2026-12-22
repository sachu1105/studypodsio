import "server-only";

import { asc, desc, eq, isNull } from "drizzle-orm";
import { getDb, schema as s } from "@/db";

export async function subjectOptions() {
  const rows = await getDb()
    .select({ id: s.subjects.id, name: s.subjects.name, exam: s.exams.name })
    .from(s.subjects)
    .innerJoin(s.exams, eq(s.exams.id, s.subjects.examId))
    .orderBy(asc(s.exams.name), asc(s.subjects.sortOrder));
  return rows.map((r) => ({ value: r.id, label: `${r.exam} › ${r.name}` }));
}

/** Every topic as "Subject › Topic" or "Subject › Topic › Subtopic", in syllabus order. */
export async function topicOptions() {
  const rows = await getDb()
    .select({ id: s.topics.id, title: s.topics.title, slug: s.topics.slug, parentId: s.topics.parentId, subject: s.subjects.name })
    .from(s.topics)
    .innerJoin(s.subjects, eq(s.subjects.id, s.topics.subjectId))
    .orderBy(asc(s.subjects.sortOrder), asc(s.topics.sortOrder), asc(s.topics.title));
  const ordered = rows.filter((r) => !r.parentId).flatMap((r) => [r, ...rows.filter((c) => c.parentId === r.id)]);
  return ordered.map((r) => {
    const parent = r.parentId ? rows.find((p) => p.id === r.parentId) : null;
    return { value: r.id, label: [r.subject, parent?.title, r.title].filter(Boolean).join(" › "), slug: r.slug };
  });
}

export async function examOptions() {
  const rows = await getDb().select({ id: s.exams.id, name: s.exams.name }).from(s.exams).orderBy(asc(s.exams.name));
  return rows.map((r) => ({ value: r.id, label: r.name }));
}

export async function bundleOptions() {
  const rows = await getDb()
    .select({ id: s.bundles.id, title: s.bundles.title, price: s.bundles.priceInr })
    .from(s.bundles)
    .orderBy(asc(s.bundles.title));
  return rows.map((r) => ({ value: r.id, label: `${r.title} (₹${r.price})` }));
}

/** Objective topics with their subject, for the topic picker in the question editor and paste import. */
export async function topicChoices() {
  const rows = await getDb()
    .select({
      id: s.topics.id,
      slug: s.topics.slug,
      title: s.topics.title,
      isPublished: s.topics.isPublished,
      subjectId: s.subjects.id,
      subjectSlug: s.subjects.slug,
      subjectName: s.subjects.name,
      examSlug: s.exams.slug,
    })
    .from(s.topics)
    .innerJoin(s.subjects, eq(s.subjects.id, s.topics.subjectId))
    .innerJoin(s.exams, eq(s.exams.id, s.subjects.examId))
    .where(eq(s.subjects.kind, "objective"))
    .orderBy(asc(s.exams.name), asc(s.subjects.sortOrder), asc(s.topics.sortOrder));
  return rows;
}

/** Objective PYQ papers, newest first, for the question editor. */
export async function objectivePaperOptions() {
  const rows = await getDb()
    .select({ id: s.pyqPapers.id, year: s.pyqPapers.year, title: s.pyqPapers.title, examId: s.pyqPapers.examId })
    .from(s.pyqPapers)
    .where(eq(s.pyqPapers.paperType, "objective"))
    .orderBy(desc(s.pyqPapers.year));
  return rows.map((r) => ({ value: r.id, label: `${r.year} · ${r.title}`, year: r.year }));
}

/** Main topics (no parent), which can hold subtopics. */
export async function parentTopicOptions() {
  const rows = await getDb()
    .select({ id: s.topics.id, title: s.topics.title, subjectId: s.topics.subjectId })
    .from(s.topics)
    .where(isNull(s.topics.parentId))
    .orderBy(asc(s.topics.sortOrder), asc(s.topics.title));
  return rows.map((r) => ({ value: r.id, label: r.title, subjectId: r.subjectId }));
}
