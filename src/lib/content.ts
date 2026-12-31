import "server-only";

import { and, asc, count, eq, inArray, sql } from "drizzle-orm";
import { unstable_cache } from "next/cache";
import { getDb, isDbConfigured, schema as s } from "@/db";
import type { PaymentMode } from "@/db/schema";
import { readTopicLinks, type TopicLink } from "@/lib/topic-links";

/*
 * Public content reads, cached across requests. Admin mutations call
 * revalidateTag(CONTENT_TAG) so edits show up immediately.
 * Note: unstable_cache JSON-serialises results, so these return plain values (no Dates).
 */
export const CONTENT_TAG = "content";
const cacheOpts = { tags: [CONTENT_TAG], revalidate: 3600 };

export type SiteSettingsData = {
  keyDatesMd: string;
  announcement: string;
  announcementActive: boolean;
  paymentMode: PaymentMode;
};

const defaultSettings: SiteSettingsData = {
  keyDatesMd: "",
  announcement: "",
  announcementActive: false,
  paymentMode: "off",
};

export const getSiteSettings = unstable_cache(
  async (): Promise<SiteSettingsData> => {
    if (!isDbConfigured) return defaultSettings;
    const [row] = await getDb()
      .select({
        keyDatesMd: s.siteSettings.keyDatesMd,
        announcement: s.siteSettings.announcement,
        announcementActive: s.siteSettings.announcementActive,
        paymentMode: s.siteSettings.paymentMode,
      })
      .from(s.siteSettings)
      .where(eq(s.siteSettings.id, 1));
    return row ?? defaultSettings;
  },
  ["site-settings"],
  cacheOpts,
);

export type ExamSummary = { id: string; slug: string; name: string; description: string };

export const getActiveExams = unstable_cache(
  async (): Promise<ExamSummary[]> => {
    if (!isDbConfigured) return [];
    return getDb()
      .select({ id: s.exams.id, slug: s.exams.slug, name: s.exams.name, description: s.exams.description })
      .from(s.exams)
      .where(eq(s.exams.isActive, true))
      .orderBy(asc(s.exams.name));
  },
  ["active-exams"],
  cacheOpts,
);

/** A topic or, when parentId is set, a subtopic. Listed in reading order: each topic, then its subtopics. */
export type SyllabusTopic = { id: string; title: string; slug: string; questionCount: number; weightageNote: string; parentId: string | null; links: TopicLink[] };

/** Topics first, each followed by its subtopics. A subtopic whose topic is hidden is shown as a topic. */
function treeOrder<T extends { id: string; parentId: string | null }>(items: T[]): T[] {
  const ids = new Set(items.map((t) => t.id));
  const roots = items.filter((t) => !t.parentId || !ids.has(t.parentId)).map((t) => (t.parentId && !ids.has(t.parentId) ? { ...t, parentId: null } : t));
  return roots.flatMap((r) => [r, ...items.filter((c) => c.parentId === r.id)]);
}
export type SyllabusSubject = {
  id: string;
  name: string;
  slug: string;
  kind: "objective" | "descriptive";
  marks: number | null;
  topics: SyllabusTopic[];
};
export type ExamSyllabus = ExamSummary & {
  subjects: SyllabusSubject[];
  totals: { subjects: number; topics: number; questions: number; papers: number };
};

/** Exam + subject → topic tree (published topics only) + practice question counts. */
export const getExamSyllabus = unstable_cache(
  async (examSlug: string): Promise<ExamSyllabus | null> => {
    if (!isDbConfigured) return null;
    const db = getDb();

    const [exam] = await db
      .select({ id: s.exams.id, slug: s.exams.slug, name: s.exams.name, description: s.exams.description })
      .from(s.exams)
      .where(and(eq(s.exams.slug, examSlug), eq(s.exams.isActive, true)));
    if (!exam) return null;

    const rows = await db
      .select({
        subjectId: s.subjects.id,
        subjectName: s.subjects.name,
        subjectSlug: s.subjects.slug,
        subjectKind: s.subjects.kind,
        subjectMarks: s.subjects.marks,
        topicId: s.topics.id,
        topicTitle: s.topics.title,
        topicSlug: s.topics.slug,
        topicPublished: s.topics.isPublished,
        topicParentId: s.topics.parentId,
        weightageNote: s.topics.weightageNote,
        links: s.topics.links,
      })
      .from(s.subjects)
      .leftJoin(s.topics, eq(s.topics.subjectId, s.subjects.id))
      .where(eq(s.subjects.examId, exam.id))
      .orderBy(asc(s.subjects.sortOrder), asc(s.subjects.name), asc(s.topics.sortOrder), asc(s.topics.title));

    const topicIds = rows.filter((r) => r.topicId && r.topicPublished).map((r) => r.topicId!);
    const counts = topicIds.length
      ? await db
          .select({ topicId: s.questions.topicId, n: count() })
          .from(s.questions)
          .where(
            and(
              inArray(s.questions.topicId, topicIds),
              eq(s.questions.isVerified, true),
              eq(s.questions.isPublished, true),
            ),
          )
          .groupBy(s.questions.topicId)
      : [];
    // Writing types (descriptive section) count their published descriptive questions instead.
    const descCounts = topicIds.length
      ? await db
          .select({ topicId: s.descriptiveQuestions.topicId, n: count() })
          .from(s.descriptiveQuestions)
          .where(and(inArray(s.descriptiveQuestions.topicId, topicIds), eq(s.descriptiveQuestions.isPublished, true)))
          .groupBy(s.descriptiveQuestions.topicId)
      : [];
    const countByTopic = new Map(counts.map((c) => [c.topicId, Number(c.n)]));
    const descByTopic = new Map(descCounts.map((c) => [c.topicId, Number(c.n)]));

    const subjects: SyllabusSubject[] = [];
    for (const r of rows) {
      let subject = subjects.find((x) => x.id === r.subjectId);
      if (!subject) {
        subject = {
          id: r.subjectId,
          name: r.subjectName,
          slug: r.subjectSlug,
          kind: r.subjectKind,
          marks: r.subjectMarks,
          topics: [],
        };
        subjects.push(subject);
      }
      if (r.topicId && r.topicPublished) {
        subject.topics.push({
          id: r.topicId,
          title: r.topicTitle!,
          slug: r.topicSlug!,
          questionCount: (r.subjectKind === "descriptive" ? descByTopic : countByTopic).get(r.topicId) ?? 0,
          weightageNote: r.weightageNote ?? "",
          parentId: r.topicParentId ?? null,
          links: readTopicLinks(r.links),
        });
      }
    }
    for (const subject of subjects) subject.topics = treeOrder(subject.topics);

    const [{ n: papers }] = await db
      .select({ n: count() })
      .from(s.pyqPapers)
      .where(and(eq(s.pyqPapers.examId, exam.id), eq(s.pyqPapers.isPublished, true)));

    const visibleSubjects = subjects.filter((x) => x.topics.length > 0);
    return {
      ...exam,
      subjects: visibleSubjects,
      totals: {
        subjects: visibleSubjects.length,
        topics: visibleSubjects.filter((x) => x.kind === "objective").reduce((n, x) => n + x.topics.length, 0),
        questions: [...countByTopic.values()].reduce((a, b) => a + b, 0),
        papers: Number(papers),
      },
    };
  },
  ["exam-syllabus-v2"],
  cacheOpts,
);

export type TopicPageData = {
  exam: { id: string; slug: string; name: string };
  subject: { id: string; name: string; kind: "objective" | "descriptive" };
  topic: {
    id: string;
    title: string;
    slug: string;
    contentMd: string;
    updatedAt: string;
    weightageNote: string;
    isStaticGk: boolean;
    links: TopicLink[];
  };
  importantCount: number;
  /** Set on a subtopic: the topic it belongs to. */
  parent: { title: string; slug: string } | null;
  /** On a topic: its published subtopics. */
  subtopics: { title: string; slug: string }[];
  files: { id: string; title: string; sizeBytes: number | null }[];
  questionCount: number;
  /** How many of those questions come from previous papers. */
  pyqCount: number;
  prev: { title: string; slug: string } | null;
  next: { title: string; slug: string } | null;
};

/**
 * Everything the topic page needs. Includes the notes body: the page decides whether to render
 * it (signed-in users only). This never leaves the server for signed-out visitors.
 */
export const getTopicPage = unstable_cache(
  async (examSlug: string, topicSlug: string): Promise<TopicPageData | null> => {
    if (!isDbConfigured) return null;
    const db = getDb();

    const [row] = await db
      .select({
        examId: s.exams.id,
        examSlug: s.exams.slug,
        examName: s.exams.name,
        subjectId: s.subjects.id,
        subjectName: s.subjects.name,
        subjectKind: s.subjects.kind,
        topicId: s.topics.id,
        title: s.topics.title,
        slug: s.topics.slug,
        contentMd: s.topics.contentMd,
        updatedAt: s.topics.updatedAt,
        weightageNote: s.topics.weightageNote,
        isStaticGk: s.topics.isStaticGk,
        links: s.topics.links,
        parentId: s.topics.parentId,
      })
      .from(s.topics)
      .innerJoin(s.subjects, eq(s.subjects.id, s.topics.subjectId))
      .innerJoin(s.exams, eq(s.exams.id, s.subjects.examId))
      .where(
        and(
          eq(s.topics.slug, topicSlug),
          eq(s.topics.isPublished, true),
          eq(s.exams.slug, examSlug),
          eq(s.exams.isActive, true),
        ),
      );
    if (!row) return null;

    const [files, [{ n, important, pyq }], ordered] = await Promise.all([
      db
        .select({ id: s.topicFiles.id, title: s.topicFiles.title, sizeBytes: s.topicFiles.sizeBytes })
        .from(s.topicFiles)
        .where(eq(s.topicFiles.topicId, row.topicId))
        .orderBy(asc(s.topicFiles.createdAt)),
      db
        .select({
          n: count(),
          important: sql<number>`count(*) filter (where ${s.questions.isImportant})`.mapWith(Number),
          pyq: sql<number>`count(*) filter (where ${s.questions.source} = 'pyq')`.mapWith(Number),
        })
        .from(s.questions)
        .where(
          and(
            eq(s.questions.topicId, row.topicId),
            eq(s.questions.isVerified, true),
            eq(s.questions.isPublished, true),
          ),
        ),
      // Reading order across the whole exam (objective topics, then the writing types), for previous/next links.
      db
        .select({ id: s.topics.id, title: s.topics.title, slug: s.topics.slug, parentId: s.topics.parentId, subjectId: s.topics.subjectId })
        .from(s.topics)
        .innerJoin(s.subjects, eq(s.subjects.id, s.topics.subjectId))
        .where(
          and(
            eq(s.subjects.examId, row.examId),
            eq(s.topics.isPublished, true),
          ),
        )
        .orderBy(asc(s.subjects.sortOrder), asc(s.subjects.name), asc(s.topics.sortOrder), asc(s.topics.title)),
    ]);

    // Reading order: subject by subject, each topic followed by its subtopics.
    const subjectOrder = [...new Set(ordered.map((t) => t.subjectId))];
    const reading = subjectOrder.flatMap((sid) => treeOrder(ordered.filter((t) => t.subjectId === sid)));
    const idx = reading.findIndex((t) => t.slug === row.slug);
    const link = (t: { title: string; slug: string }) => ({ title: t.title, slug: t.slug });
    const parent = row.parentId ? ordered.find((t) => t.id === row.parentId) : undefined;
    return {
      exam: { id: row.examId, slug: row.examSlug, name: row.examName },
      subject: { id: row.subjectId, name: row.subjectName, kind: row.subjectKind },
      topic: {
        id: row.topicId,
        title: row.title,
        slug: row.slug,
        contentMd: row.contentMd,
        updatedAt: row.updatedAt.toISOString(),
        weightageNote: row.weightageNote,
        isStaticGk: row.isStaticGk,
        links: readTopicLinks(row.links),
      },
      importantCount: Number(important),
      parent: parent ? link(parent) : null,
      subtopics: ordered.filter((t) => t.parentId === row.topicId).map(link),
      files,
      questionCount: Number(n),
      pyqCount: Number(pyq),
      prev: idx > 0 ? link(reading[idx - 1]) : null,
      next: idx >= 0 && idx < reading.length - 1 ? link(reading[idx + 1]) : null,
    };
  },
  ["topic-page-v3"],
  cacheOpts,
);

/** For generateStaticParams and the sitemap. */
export const getAllTopicPaths = unstable_cache(
  async (): Promise<{ examSlug: string; topicSlug: string; updatedAt: string }[]> => {
    if (!isDbConfigured) return [];
    const rows = await getDb()
      .select({ examSlug: s.exams.slug, topicSlug: s.topics.slug, updatedAt: s.topics.updatedAt })
      .from(s.topics)
      .innerJoin(s.subjects, eq(s.subjects.id, s.topics.subjectId))
      .innerJoin(s.exams, eq(s.exams.id, s.subjects.examId))
      .where(and(eq(s.topics.isPublished, true), eq(s.exams.isActive, true)));
    return rows.map((r) => ({ ...r, updatedAt: r.updatedAt.toISOString() }));
  },
  ["topic-paths"],
  cacheOpts,
);
