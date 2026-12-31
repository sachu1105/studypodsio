import "server-only";

import { and, eq, inArray, max, or } from "drizzle-orm";
import type { z } from "zod";
import { getDb, schema as s } from "@/db";
import { CA_CATEGORY_LABELS, editionPublishedAt, formatCaWeekday, todayIST } from "@/lib/ca/constants";
import { pgCode } from "@/lib/db-errors";
import { JsonSyntaxError, lineForPath, parseJsonWithLines } from "@/lib/import/json-pos";
import {
  IMPORT_SCHEMAS,
  KNOWN_KEYS,
  type currentAffairsFileSchema,
  type descriptiveFileSchema,
  type ImportType,
  type pyqFileSchema,
  type questionsFileSchema,
  type syllabusFileSchema,
  type topicsFileSchema,
} from "@/lib/import/schemas";
import { normalizeQuestion, similarity, titleFromSlug } from "@/lib/import/text";
import { syncPaperTest } from "@/lib/pyq-sync";
import { siteConfig } from "@/lib/site";
import { slugify } from "@/lib/utils";

/*
 * One engine for every JSON import. Steps: parse (with line numbers) → schema check → resolve slugs and
 * find duplicates (reads only) → write everything in ONE transaction. A dry run runs the same transaction
 * and rolls it back, so what it reports is exactly what a real import would do. Any error: nothing is saved.
 */

export type ImportOptions = {
  /** Unknown topic slugs become new (unpublished) topics instead of errors. */
  createMissingTopics: boolean;
  /** Mark manual and PYQ questions verified. AI-sourced questions are always unverified. */
  verify: boolean;
  /** Publish the imported questions. */
  publish: boolean;
  /** Skip questions that already exist (same topic, same normalised text). */
  skipDuplicates: boolean;
};

export type ImportIssue = { line: number | null; path: string; message: string };
export type RowStatus = "new" | "update" | "duplicate" | "error";
export type ImportRow = {
  line: number | null;
  /** JSON pointer of the item, e.g. /questions/3 */
  path: string;
  index: number;
  label: string;
  context: string;
  status: RowStatus;
  note?: string;
};
export type ImportReport = {
  type: ImportType;
  dryRun: boolean;
  committed: boolean;
  errors: ImportIssue[];
  warnings: ImportIssue[];
  rows: ImportRow[];
  counts: Record<RowStatus, number>;
  createdTopics: string[];
  paper: { id: string | null; title: string; year: number; type: string; isNew: boolean; questionCount?: number } | null;
  /** For cache refreshes after a commit. */
  affected: { paperIds: string[]; topicSlugs: string[] };
};

const MAX_BYTES = 5_000_000;

type Tx = Parameters<Parameters<ReturnType<typeof getDb>["transaction"]>[0]>[0];
type At = (path: PropertyKey[]) => number | null;

class Rollback extends Error {}

const ptr = (path: PropertyKey[]) => (path.length ? `/${path.map(String).join("/")}` : "");
const pathLabel = (path: PropertyKey[]) =>
  path.reduce<string>((acc, p) => (typeof p === "number" ? `${acc}[${p}]` : acc ? `${acc}.${String(p)}` : String(p)), "");
const clip = (t: string, n = 90) => (t.length > n ? `${t.slice(0, n - 1)}…` : t).replace(/\s+/g, " ");

function emptyReport(type: ImportType, dryRun: boolean): ImportReport {
  return {
    type,
    dryRun,
    committed: false,
    errors: [],
    warnings: [],
    rows: [],
    counts: { new: 0, update: 0, duplicate: 0, error: 0 },
    createdTopics: [],
    paper: null,
    affected: { paperIds: [], topicSlugs: [] },
  };
}

function friendlyDbError(err: unknown) {
  const code = pgCode(err);
  const detail = (err as { detail?: string; cause?: { detail?: string } })?.detail ?? (err as { cause?: { detail?: string } })?.cause?.detail;
  if (code === "23505") return `Something in this file already exists${detail ? `: ${detail}` : ""}.`;
  if (code === "23514") return `A value broke a database rule${detail ? `: ${detail}` : ""}.`;
  if (code === "23503") return "The file refers to something that no longer exists.";
  console.error("[import] unexpected database error", err);
  return "The database rejected the import. Nothing was saved.";
}

function unknownKeyWarnings(type: ImportType, value: unknown, report: ImportReport, at: At) {
  const known = KNOWN_KEYS[type];
  const check = (obj: unknown, keys: string[] | undefined, path: PropertyKey[]) => {
    if (!keys || !obj || typeof obj !== "object" || Array.isArray(obj)) return;
    for (const k of Object.keys(obj)) {
      if (!keys.includes(k)) {
        report.warnings.push({ line: at([...path, k]), path: ptr([...path, k]), message: `Unknown field "${k}" is ignored (a typo?)` });
      }
    }
  };
  check(value, known.root, []);
  const v = value as Record<string, unknown> | null;
  if (!v || typeof v !== "object") return;
  if (type === "syllabus") {
    const list = (x: unknown) => (Array.isArray(x) ? (x as Record<string, unknown>[]) : []);
    list(v.subjects).forEach((sub, i) => {
      check(sub, known.subject, ["subjects", i]);
      list(sub?.topics).forEach((tp, j) => {
        check(tp, known.topic, ["subjects", i, "topics", j]);
        list(tp?.subtopics).forEach((sb, k) => check(sb, known.subtopic, ["subjects", i, "topics", j, "subtopics", k]));
      });
    });
    return;
  }
  check(v.paper, known.paper, ["paper"]);
  const listKey = listKeyOf(type);
  if (!Array.isArray(v[listKey])) return;
  (v[listKey] as unknown[]).forEach((item, i) => {
    check(item, known.item, [listKey, i]);
    const mcqs = (item as Record<string, unknown> | null)?.mcqs;
    if (known.mcq && Array.isArray(mcqs)) mcqs.forEach((m, j) => check(m, known.mcq, [listKey, i, "mcqs", j]));
  });
}

/** The key of the main list in each format. */
function listKeyOf(type: ImportType) {
  return type === "topics" ? "topics" : type === "current_affairs" ? "news" : "questions";
}

// ── Shared resolution ─────────────────────────────────────────────────────────
type Structure = {
  exam: { id: string; slug: string };
  subjectBySlug: Map<string, { id: string; slug: string; name: string; kind: "objective" | "descriptive" }>;
  /** Topic slugs are unique across the whole site. */
  topicBySlug: Map<string, { id: string; slug: string; subjectId: string; title: string; parentId: string | null }>;
  /** Topics to create (slug → subject id), filled during resolution, written first. */
  pendingTopics: Map<string, string>;
};

async function loadStructure(tx: Tx, examSlug: string, report: ImportReport, at: At): Promise<Structure | null> {
  const [exam] = await tx.select({ id: s.exams.id, slug: s.exams.slug }).from(s.exams).where(eq(s.exams.slug, examSlug));
  if (!exam) {
    const exams = await tx.select({ slug: s.exams.slug }).from(s.exams);
    report.errors.push({
      line: at(["exam"]),
      path: "/exam",
      message: `Unknown exam "${examSlug}". Known: ${exams.map((e) => e.slug).join(", ") || "none"}`,
    });
    return null;
  }
  const [subjects, topics] = await Promise.all([
    tx
      .select({ id: s.subjects.id, slug: s.subjects.slug, name: s.subjects.name, kind: s.subjects.kind })
      .from(s.subjects)
      .where(eq(s.subjects.examId, exam.id)),
    tx
      .select({ id: s.topics.id, slug: s.topics.slug, subjectId: s.topics.subjectId, title: s.topics.title, parentId: s.topics.parentId })
      .from(s.topics),
  ]);
  return {
    exam,
    subjectBySlug: new Map(subjects.map((x) => [x.slug, x])),
    topicBySlug: new Map(topics.map((t) => [t.slug, t])),
    pendingTopics: new Map(),
  };
}

/** Checks subject + topic slugs. Returns true when usable (existing, or queued for creation). */
function resolveTopic(
  st: Structure,
  subjectSlug: string | undefined,
  topicSlug: string,
  path: PropertyKey[],
  opts: ImportOptions,
  report: ImportReport,
  at: At,
  expectKind: "objective" | "descriptive" = "objective",
): boolean {
  if (!subjectSlug) {
    // Topic slugs are unique across the site, so the topic alone is enough when it exists.
    const topic = st.topicBySlug.get(topicSlug);
    const owner = topic && [...st.subjectBySlug.values()].find((x) => x.id === topic.subjectId);
    if (topic && owner) return resolveTopic(st, owner.slug, topicSlug, path, opts, report, at, expectKind);
    if (st.pendingTopics.has(topicSlug)) return true;
    report.errors.push({
      line: at([...path, "topic"]),
      path: ptr([...path, "topic"]),
      message: topic
        ? `Topic "${topicSlug}" belongs to another exam`
        : `Unknown topic "${topicSlug}". Import the syllabus first, or add "subject" and tick “Create missing topics”.`,
    });
    return false;
  }
  const subject = st.subjectBySlug.get(subjectSlug);
  if (!subject) {
    const known = [...st.subjectBySlug.values()].filter((x) => x.kind === expectKind).map((x) => x.slug);
    report.errors.push({
      line: at([...path, "subject"]),
      path: ptr([...path, "subject"]),
      message: `Unknown subject "${subjectSlug}". Known: ${known.join(", ") || "none"}`,
    });
    return false;
  }
  if (subject.kind !== expectKind) {
    report.errors.push({
      line: at([...path, "subject"]),
      path: ptr([...path, "subject"]),
      message: `"${subjectSlug}" is a ${subject.kind} section; this import needs ${expectKind} topics`,
    });
    return false;
  }
  const topic = st.topicBySlug.get(topicSlug);
  if (topic) {
    if (topic.subjectId !== subject.id) {
      const owner = [...st.subjectBySlug.values()].find((x) => x.id === topic.subjectId);
      report.errors.push({
        line: at([...path, "topic"]),
        path: ptr([...path, "topic"]),
        message: `Topic "${topicSlug}" belongs to ${owner ? `"${owner.slug}"` : "another exam"}, not "${subjectSlug}"`,
      });
      return false;
    }
    return true;
  }
  const pendingSubject = st.pendingTopics.get(topicSlug);
  if (pendingSubject) {
    if (pendingSubject !== subject.id) {
      report.errors.push({
        line: at([...path, "topic"]),
        path: ptr([...path, "topic"]),
        message: `New topic "${topicSlug}" is used under two different subjects`,
      });
      return false;
    }
    return true;
  }
  if (opts.createMissingTopics) {
    st.pendingTopics.set(topicSlug, subject.id);
    return true;
  }
  report.errors.push({
    line: at([...path, "topic"]),
    path: ptr([...path, "topic"]),
    message: `Unknown topic "${topicSlug}" in "${subjectSlug}". Tick “Create missing topics” to add it.`,
  });
  return false;
}

/** "subject › topic" for preview rows, filling in the subject when the file leaves it out. */
function where(st: Structure, subjectSlug: string | undefined, topicSlug: string | undefined) {
  if (!topicSlug) return subjectSlug ?? "";
  const topic = st.topicBySlug.get(topicSlug);
  const subject = subjectSlug ?? [...st.subjectBySlug.values()].find((x) => x.id === topic?.subjectId)?.slug;
  const parent = topic?.parentId ? [...st.topicBySlug.values()].find((t) => t.id === topic.parentId)?.slug : null;
  return [subject, parent, topicSlug].filter(Boolean).join(" › ");
}

/** Inserts queued topics (unpublished, for an admin to finish) and returns slug → id for all topics. */
async function createPendingTopics(tx: Tx, st: Structure, report: ImportReport) {
  const ids = new Map([...st.topicBySlug.values()].map((t) => [t.slug, t.id]));
  for (const [slug, subjectId] of st.pendingTopics) {
    const [{ m }] = await tx.select({ m: max(s.topics.sortOrder) }).from(s.topics).where(eq(s.topics.subjectId, subjectId));
    const [row] = await tx
      .insert(s.topics)
      .values({ subjectId, slug, title: titleFromSlug(slug), sortOrder: (m ?? -1) + 1, isPublished: false })
      .returning({ id: s.topics.id });
    ids.set(slug, row.id);
    report.createdTopics.push(slug);
  }
  return ids;
}

async function resolveBundle(
  tx: Tx,
  examId: string,
  access: "free" | "bundle",
  bundle: string | null | undefined,
  report: ImportReport,
  at: At,
): Promise<string | null> {
  const base = "paper";
  if (access !== "bundle") return null;
  if (!bundle) {
    report.errors.push({ line: at([base, "access"]), path: `/${base}/bundle`, message: 'bundle is required when access is "bundle"' });
    return null;
  }
  const bundles = await tx.select({ id: s.bundles.id, title: s.bundles.title }).from(s.bundles).where(eq(s.bundles.examId, examId));
  const want = bundle.trim().toLowerCase();
  const found = bundles.find((b) => b.id === bundle || b.title.toLowerCase() === want || slugify(b.title) === slugify(bundle));
  if (!found) {
    report.errors.push({
      line: at([base, "bundle"]),
      path: `/${base}/bundle`,
      message: `Unknown bundle "${bundle}". Use one of: ${bundles.map((b) => slugify(b.title)).join(", ") || "(create a bundle first)"}`,
    });
    return null;
  }
  return found.id;
}

/** Existing MCQs in these topics, keyed by topic slug + normalised text. */
async function existingQuestionKeys(tx: Tx, st: Structure, topicSlugs: string[], excludePaperId?: string) {
  const topicIds = topicSlugs.map((t) => st.topicBySlug.get(t)?.id).filter((x): x is string => Boolean(x));
  const keys = new Set<string>();
  if (!topicIds.length) return keys;
  const slugById = new Map([...st.topicBySlug.values()].map((t) => [t.id, t.slug]));
  const rows = await tx
    .select({ topicId: s.questions.topicId, text: s.questions.questionText, paperId: s.questions.pyqPaperId })
    .from(s.questions)
    .where(inArray(s.questions.topicId, topicIds));
  for (const r of rows) {
    if (excludePaperId && r.paperId === excludePaperId) continue;
    keys.add(`${slugById.get(r.topicId)}::${normalizeQuestion(r.text)}`);
  }
  return keys;
}

// ── Questions ─────────────────────────────────────────────────────────────────
async function importQuestions(tx: Tx, data: z.output<typeof questionsFileSchema>, opts: ImportOptions, report: ImportReport, at: At) {
  const st = await loadStructure(tx, data.exam, report, at);
  if (!st) return;

  const ok = data.questions.map((q, i) => resolveTopic(st, q.subject, q.topic, ["questions", i], opts, report, at));
  const existing = await existingQuestionKeys(tx, st, [...new Set(data.questions.map((q) => q.topic))]);
  const seen = new Set<string>();
  const toInsert: { i: number; q: (typeof data.questions)[number] }[] = [];

  data.questions.forEach((q, i) => {
    const path = ["questions", i];
    const row: ImportRow = {
      line: at(path),
      path: ptr(path),
      index: i,
      label: clip(q.question),
      context: where(st, q.subject, q.topic),
      status: ok[i] ? "new" : "error",
    };
    if (q.source === "pyq" && !q.pyq_year) {
      report.warnings.push({ line: at(path), path: ptr(path), message: "A PYQ without pyq_year (use the PYQ paper import for full papers)" });
    }
    if (ok[i]) {
      const key = `${q.topic}::${normalizeQuestion(q.question)}`;
      const dupe = existing.has(key) ? "already in the question bank" : seen.has(key) ? "repeated in this file" : null;
      seen.add(key);
      if (dupe && opts.skipDuplicates) {
        row.status = "duplicate";
        row.note = `Duplicate: ${dupe} (skipped)`;
      } else {
        if (dupe) row.note = `Possible duplicate: ${dupe}`;
        toInsert.push({ i, q });
      }
    }
    report.rows.push(row);
  });
  if (report.errors.length) return;

  const topicIds = await createPendingTopics(tx, st, report);
  const values = toInsert.map(({ q }) => ({
    topicId: topicIds.get(q.topic)!,
    questionText: q.question,
    optionA: q.options[0],
    optionB: q.options[1],
    optionC: q.options[2],
    optionD: q.options[3],
    correctOption: q.answer,
    explanationMd: q.explanation,
    difficulty: q.difficulty ?? null,
    isImportant: q.important,
    isOutdated: q.outdated,
    source: q.source,
    pyqYear: q.pyq_year ?? null,
    // AI-prepared content always needs a human check before it goes live.
    isVerified: q.source === "ai" ? false : opts.verify,
    isPublished: opts.publish,
  }));
  for (let i = 0; i < values.length; i += 500) await tx.insert(s.questions).values(values.slice(i, i + 500));
  report.affected.topicSlugs = [...new Set(toInsert.map(({ q }) => q.topic))];
}

// ── Full PYQ paper ────────────────────────────────────────────────────────────
async function upsertPaper(
  tx: Tx,
  examId: string,
  paper: z.output<typeof pyqFileSchema>["paper"] | NonNullable<z.output<typeof descriptiveFileSchema>["paper"]>,
  bundleId: string | null,
) {
  // A file that names a bundle puts the paper in it; whether it is then paid is the bundle's status (Admin → Bundles).
  // A file that doesn't leaves an existing paper where it is, so uploading a correction never makes a paid paper free.
  const [bundle] = bundleId ? await tx.select({ onSale: s.bundles.isActive }).from(s.bundles).where(eq(s.bundles.id, bundleId)) : [];
  const sale = bundle ? { bundleId, access: bundle.onSale ? ("bundle" as const) : ("free" as const) } : {};
  const values = {
    examId,
    year: paper.year,
    paperType: paper.type,
    title: paper.title,
    examDate: paper.exam_date ?? null,
    durationMinutes: paper.duration_minutes,
    totalMarks: paper.total_marks ?? null,
    marksPerQuestion: "marks_per_question" in paper ? paper.marks_per_question : 1,
    negativeMark: "negative_mark" in paper ? paper.negative_mark : 0,
    ...sale,
    sourceNote: paper.source_note,
    isPublished: paper.published,
  };
  const [row] = await tx
    .insert(s.pyqPapers)
    .values(values)
    .onConflictDoUpdate({ target: [s.pyqPapers.examId, s.pyqPapers.year, s.pyqPapers.paperType], set: values })
    .returning({ id: s.pyqPapers.id });
  return row.id;
}

async function findPaper(tx: Tx, examId: string, year: number, type: "objective" | "descriptive") {
  const [p] = await tx
    .select({ id: s.pyqPapers.id })
    .from(s.pyqPapers)
    .where(and(eq(s.pyqPapers.examId, examId), eq(s.pyqPapers.year, year), eq(s.pyqPapers.paperType, type)));
  return p ?? null;
}

async function paperHasAttempts(tx: Tx, paperId: string) {
  const [row] = await tx
    .select({ id: s.attempts.id })
    .from(s.attempts)
    .innerJoin(s.tests, eq(s.tests.id, s.attempts.testId))
    .where(eq(s.tests.pyqPaperId, paperId))
    .limit(1);
  return Boolean(row);
}

function checkDuplicateNumbers(nos: (number | null | undefined)[], report: ImportReport, at: At) {
  const firstAt = new Map<number, number>();
  nos.forEach((no, i) => {
    if (!no) return;
    if (firstAt.has(no)) {
      report.errors.push({
        line: at(["questions", i, "no"]),
        path: ptr(["questions", i, "no"]),
        message: `Question number ${no} is used twice (also questions[${firstAt.get(no)}])`,
      });
    } else firstAt.set(no, i);
  });
}

async function importPyq(tx: Tx, data: z.output<typeof pyqFileSchema>, opts: ImportOptions, report: ImportReport, at: At) {
  const st = await loadStructure(tx, data.exam, report, at);
  if (!st) return;
  const bundleId = await resolveBundle(tx, st.exam.id, data.paper.access, data.paper.bundle, report, at);
  const existingPaper = await findPaper(tx, st.exam.id, data.paper.year, "objective");
  report.paper = { id: existingPaper?.id ?? null, title: data.paper.title, year: data.paper.year, type: "objective", isNew: !existingPaper };

  checkDuplicateNumbers(data.questions.map((q) => q.no), report, at);
  const ok = data.questions.map((q, i) => resolveTopic(st, q.subject, q.topic, ["questions", i], opts, report, at));

  const current = existingPaper
    ? await tx
        .select({ id: s.questions.id, no: s.questions.pyqQuestionNo })
        .from(s.questions)
        .where(eq(s.questions.pyqPaperId, existingPaper.id))
    : [];
  const byNo = new Map(current.filter((c) => c.no !== null).map((c) => [c.no!, c.id]));
  const bank = await existingQuestionKeys(tx, st, [...new Set(data.questions.map((q) => q.topic))], existingPaper?.id);

  data.questions.forEach((q, i) => {
    const path = ["questions", i];
    const row: ImportRow = {
      line: at(path),
      path: ptr(path),
      index: i,
      label: `Q${q.no}. ${clip(q.question)}`,
      context: where(st, q.subject, q.topic),
      status: !ok[i] ? "error" : byNo.has(q.no) ? "update" : "new",
    };
    const notes: string[] = [];
    if (bank.has(`${q.topic}::${normalizeQuestion(q.question)}`)) notes.push("Same text exists in the topic bank");
    if (q.outdated) notes.push("Marked outdated");
    if (notes.length) row.note = notes.join(" · ");
    report.rows.push(row);
  });
  const inFile = new Set(data.questions.map((q) => q.no));
  const leftOut = [...byNo.keys()].filter((no) => !inFile.has(no)).sort((a, b) => a - b);
  if (leftOut.length) {
    report.warnings.push({
      line: at(["questions"]),
      path: "/questions",
      message: `Question${leftOut.length > 1 ? "s" : ""} ${leftOut.join(", ")} exist in this paper but not in the file; left unchanged`,
    });
  }
  if (existingPaper && (await paperHasAttempts(tx, existingPaper.id))) {
    report.warnings.push({
      line: at(["paper"]),
      path: "/paper",
      message: "Students have attempted this paper: corrections apply to their reviews; timing and question list stay frozen.",
    });
  }
  if (report.errors.length) return;

  const topicIds = await createPendingTopics(tx, st, report);
  const paperId = await upsertPaper(tx, st.exam.id, data.paper, bundleId);
  const valuesFor = (q: (typeof data.questions)[number]) => ({
    topicId: topicIds.get(q.topic)!,
    questionText: q.question,
    optionA: q.options[0],
    optionB: q.options[1],
    optionC: q.options[2],
    optionD: q.options[3],
    correctOption: q.answer,
    explanationMd: q.explanation,
    difficulty: q.difficulty ?? null,
    isImportant: q.important,
    isOutdated: q.outdated,
    source: "pyq" as const,
    pyqYear: data.paper.year,
    pyqPaperId: paperId,
    pyqQuestionNo: q.no,
    isVerified: opts.verify,
    isPublished: opts.publish,
  });
  const fresh = data.questions.filter((q) => !byNo.has(q.no)).map(valuesFor);
  for (let i = 0; i < fresh.length; i += 500) await tx.insert(s.questions).values(fresh.slice(i, i + 500));
  for (const q of data.questions.filter((x) => byNo.has(x.no))) {
    await tx.update(s.questions).set(valuesFor(q)).where(eq(s.questions.id, byNo.get(q.no)!));
  }
  const synced = await syncPaperTest(tx, paperId);
  report.paper = { ...report.paper, id: paperId, questionCount: synced?.questionCount };
  report.affected.paperIds = [paperId];
  report.affected.topicSlugs = [...new Set(data.questions.map((q) => q.topic))];
}

// ── Descriptive ───────────────────────────────────────────────────────────────
async function importDescriptive(
  tx: Tx,
  data: z.output<typeof descriptiveFileSchema>,
  opts: ImportOptions,
  report: ImportReport,
  at: At,
) {
  const st = await loadStructure(tx, data.exam, report, at);
  if (!st) return;
  const descSubjects = [...st.subjectBySlug.values()].filter((x) => x.kind === "descriptive");
  if (!descSubjects.length) {
    report.errors.push({ line: at(["exam"]), path: "/exam", message: "This exam has no descriptive section. Add a subject of kind “descriptive” first." });
    return;
  }

  // Writing types are topics under the exam's descriptive section(s).
  const ok = data.questions.map((q, i) => {
    const topic = st.topicBySlug.get(q.writing_type);
    const path = ["questions", i, "writing_type"];
    if (topic) {
      if (descSubjects.some((d) => d.id === topic.subjectId)) return true;
      report.errors.push({ line: at(path), path: ptr(path), message: `"${q.writing_type}" is not a writing type of the descriptive section` });
      return false;
    }
    if (st.pendingTopics.has(q.writing_type)) return true;
    if (opts.createMissingTopics) {
      st.pendingTopics.set(q.writing_type, descSubjects[0].id);
      return true;
    }
    const known = [...st.topicBySlug.values()].filter((t) => descSubjects.some((d) => d.id === t.subjectId)).map((t) => t.slug);
    report.errors.push({
      line: at(path),
      path: ptr(path),
      message: `Unknown writing type "${q.writing_type}". Known: ${known.join(", ") || "none"}. Tick “Create missing topics” to add it.`,
    });
    return false;
  });

  let bundleId: string | null = null;
  let existingPaper: { id: string } | null = null;
  if (data.paper) {
    bundleId = await resolveBundle(tx, st.exam.id, data.paper.access, data.paper.bundle, report, at);
    existingPaper = await findPaper(tx, st.exam.id, data.paper.year, "descriptive");
    report.paper = { id: existingPaper?.id ?? null, title: data.paper.title, year: data.paper.year, type: "descriptive", isNew: !existingPaper };
    checkDuplicateNumbers(data.questions.map((q) => q.no), report, at);
  }
  const byNo = new Map<number, string>();
  if (existingPaper) {
    const rows = await tx
      .select({ id: s.descriptiveQuestions.id, no: s.descriptiveQuestions.pyqQuestionNo })
      .from(s.descriptiveQuestions)
      .where(eq(s.descriptiveQuestions.pyqPaperId, existingPaper.id));
    for (const r of rows) if (r.no !== null) byNo.set(r.no, r.id);
  }

  // Without a paper: skip prompts that already exist for the writing type.
  const existingPrompts = new Set<string>();
  if (!data.paper) {
    const topicIds = data.questions.map((q) => st.topicBySlug.get(q.writing_type)?.id).filter((x): x is string => Boolean(x));
    if (topicIds.length) {
      const slugById = new Map([...st.topicBySlug.values()].map((t) => [t.id, t.slug]));
      const rows = await tx
        .select({ topicId: s.descriptiveQuestions.topicId, prompt: s.descriptiveQuestions.promptMd })
        .from(s.descriptiveQuestions)
        .where(inArray(s.descriptiveQuestions.topicId, topicIds));
      for (const r of rows) existingPrompts.add(`${slugById.get(r.topicId)}::${normalizeQuestion(r.prompt)}`);
    }
  }
  const seen = new Set<string>();
  const insertIdx: number[] = [];
  const updateIdx: number[] = [];
  data.questions.forEach((q, i) => {
    const path = ["questions", i];
    const row: ImportRow = {
      line: at(path),
      path: ptr(path),
      index: i,
      label: `${q.no ? `Q${q.no}. ` : ""}${clip(q.prompt)}`,
      context: q.writing_type,
      status: ok[i] ? "new" : "error",
    };
    const rubricTotal = q.rubric.reduce((n, r) => n + r.marks, 0);
    if (q.rubric.length && Math.abs(rubricTotal - q.marks) > 0.001) {
      report.warnings.push({ line: at([...path, "rubric"]), path: ptr([...path, "rubric"]), message: `Rubric adds up to ${rubricTotal}, but marks is ${q.marks}` });
    }
    if (ok[i]) {
      if (data.paper && q.no && byNo.has(q.no)) {
        row.status = "update";
        updateIdx.push(i);
      } else if (!data.paper) {
        const key = `${q.writing_type}::${normalizeQuestion(q.prompt)}`;
        const dupe = existingPrompts.has(key) ? "already exists" : seen.has(key) ? "repeated in this file" : null;
        seen.add(key);
        if (dupe && opts.skipDuplicates) {
          row.status = "duplicate";
          row.note = `Duplicate: ${dupe} (skipped)`;
        } else insertIdx.push(i);
      } else insertIdx.push(i);
    }
    report.rows.push(row);
  });
  if (report.errors.length) return;

  const topicIds = await createPendingTopics(tx, st, report);
  const paperId = data.paper ? await upsertPaper(tx, st.exam.id, data.paper, bundleId) : null;
  const valuesFor = (q: (typeof data.questions)[number]) => ({
    examId: st.exam.id,
    topicId: topicIds.get(q.writing_type)!,
    pyqPaperId: paperId,
    pyqQuestionNo: paperId ? (q.no ?? null) : null,
    promptMd: q.prompt,
    passageMd: q.passage,
    instructionsMd: q.instructions,
    wordLimit: q.word_limit ?? null,
    marks: q.marks,
    suggestedMinutes: q.suggested_minutes ?? null,
    modelAnswerMd: q.model_answer,
    rubric: q.rubric,
    isImportant: q.important,
    isPublished: q.published && opts.publish,
    sortOrder: q.no ?? 0,
  });
  if (insertIdx.length) await tx.insert(s.descriptiveQuestions).values(insertIdx.map((i) => valuesFor(data.questions[i])));
  for (const i of updateIdx) {
    const q = data.questions[i];
    await tx.update(s.descriptiveQuestions).set(valuesFor(q)).where(eq(s.descriptiveQuestions.id, byNo.get(q.no!)!));
  }
  if (paperId) {
    const synced = await syncPaperTest(tx, paperId);
    report.paper = { ...report.paper!, id: paperId, questionCount: synced?.questionCount };
    report.affected.paperIds = [paperId];
  }
  report.affected.topicSlugs = [...new Set(data.questions.map((q) => q.writing_type))];
}

// ── Topics (notes) ────────────────────────────────────────────────────────────
type TopicFields = {
  title: string;
  content_md?: string;
  weightage_note?: string;
  is_static_gk?: boolean;
  order?: number;
  published?: boolean;
};
const topicColumns = (t: TopicFields) => ({
  title: t.title,
  ...(t.content_md !== undefined ? { contentMd: t.content_md } : {}),
  ...(t.weightage_note !== undefined ? { weightageNote: t.weightage_note } : {}),
  ...(t.is_static_gk !== undefined ? { isStaticGk: t.is_static_gk } : {}),
  ...(t.order !== undefined ? { sortOrder: t.order } : {}),
  ...(t.published !== undefined ? { isPublished: t.published } : {}),
});

async function importTopics(tx: Tx, data: z.output<typeof topicsFileSchema>, opts: ImportOptions, report: ImportReport, at: At) {
  const st = await loadStructure(tx, data.exam, report, at);
  if (!st) return;
  const firstAt = new Map<string, number>();
  const plan: { i: number; subjectId: string; existingId: string | null }[] = [];
  const hasChildren = new Set([...st.topicBySlug.values()].map((t) => t.parentId).filter(Boolean));

  data.topics.forEach((t, i) => {
    const path = ["topics", i];
    const row: ImportRow = {
      line: at(path),
      path: ptr(path),
      index: i,
      label: t.parent ? `Subtopic: ${t.title}` : t.title,
      context: [t.subject, t.parent, t.slug].filter(Boolean).join(" › "),
      status: "new",
    };
    report.rows.push(row);
    const fail = (key: string, message: string) => {
      report.errors.push({ line: at([...path, key]), path: ptr([...path, key]), message });
      row.status = "error";
    };
    if (firstAt.has(t.slug)) return fail("slug", `Slug "${t.slug}" is used twice in this file`);
    firstAt.set(t.slug, i);
    const subject = st.subjectBySlug.get(t.subject);
    if (!subject) return fail("subject", `Unknown subject "${t.subject}". Known: ${[...st.subjectBySlug.keys()].join(", ")}`);
    const existing = st.topicBySlug.get(t.slug);
    if (existing && existing.subjectId !== subject.id) {
      const owner = [...st.subjectBySlug.values()].find((x) => x.id === existing.subjectId);
      return fail("slug", `Topic "${t.slug}" already exists under ${owner ? `"${owner.slug}"` : "another exam"}. Slugs are unique across the site.`);
    }
    if (t.parent) {
      if (t.parent === t.slug) return fail("parent", "A topic can't be its own parent");
      const parent = st.topicBySlug.get(t.parent);
      const inFile = data.topics.slice(0, i).find((x) => x.slug === t.parent);
      if (!parent && !inFile) return fail("parent", `Unknown parent topic "${t.parent}". List it earlier in the file or import it first.`);
      if ((parent && parent.parentId) || inFile?.parent) return fail("parent", `"${t.parent}" is itself a subtopic. Subtopics go one level deep.`);
      if ((parent && parent.subjectId !== subject.id) || (inFile && inFile.subject !== t.subject)) {
        return fail("parent", `"${t.parent}" is in a different subject`);
      }
      if (existing && hasChildren.has(existing.id)) return fail("parent", `"${t.slug}" has subtopics of its own, so it can't become a subtopic`);
    }
    row.status = existing ? "update" : "new";
    plan.push({ i, subjectId: subject.id, existingId: existing?.id ?? null });
  });
  if (report.errors.length) return;

  const idBySlug = new Map([...st.topicBySlug.values()].map((t) => [t.slug, t.id]));
  for (const { i, subjectId, existingId } of plan) {
    const t = data.topics[i];
    const fields = { ...topicColumns(t), ...(t.parent ? { parentId: idBySlug.get(t.parent)! } : {}) };
    if (existingId) {
      await tx.update(s.topics).set(fields).where(eq(s.topics.id, existingId));
    } else {
      const [{ m }] = await tx.select({ m: max(s.topics.sortOrder) }).from(s.topics).where(eq(s.topics.subjectId, subjectId));
      const [row] = await tx
        .insert(s.topics)
        .values({ subjectId, slug: t.slug, sortOrder: (m ?? -1) + 1, isPublished: opts.publish, ...fields })
        .returning({ id: s.topics.id });
      idBySlug.set(t.slug, row.id);
    }
  }
  report.affected.topicSlugs = data.topics.map((t) => t.slug);
}

// ── Syllabus: subjects → topics → optional subtopics ──────────────────────────
async function importSyllabus(tx: Tx, data: z.output<typeof syllabusFileSchema>, opts: ImportOptions, report: ImportReport, at: At) {
  const st = await loadStructure(tx, data.exam, report, at);
  if (!st) return;
  const hasChildren = new Set([...st.topicBySlug.values()].map((t) => t.parentId).filter(Boolean));
  const subjectSeen = new Set<string>();
  const topicSeen = new Set<string>();
  type TopicPlan = { item: TopicFields & { slug: string }; subjectSlug: string; parentSlug: string | null; existingId: string | null };
  const topicPlans: TopicPlan[] = [];

  const addRow = (path: PropertyKey[], label: string, context: string, existing: boolean) => {
    const row: ImportRow = { line: at(path), path: ptr(path), index: report.rows.length, label, context, status: existing ? "update" : "new" };
    report.rows.push(row);
    return (key: string, message: string) => {
      report.errors.push({ line: at([...path, key]), path: ptr([...path, key]), message });
      row.status = "error";
    };
  };

  const planTopic = (item: TopicFields & { slug: string }, path: PropertyKey[], subjectSlug: string, parentSlug: string | null) => {
    const existing = st.topicBySlug.get(item.slug);
    const fail = addRow(
      path,
      `${parentSlug ? "Subtopic" : "Topic"}: ${item.title}`,
      [subjectSlug, parentSlug, item.slug].filter(Boolean).join(" › "),
      Boolean(existing),
    );
    if (topicSeen.has(item.slug)) return fail("slug", `Slug "${item.slug}" is used twice in this file`);
    topicSeen.add(item.slug);
    const subject = st.subjectBySlug.get(subjectSlug);
    if (existing && existing.subjectId !== subject?.id) {
      const owner = [...st.subjectBySlug.values()].find((x) => x.id === existing.subjectId);
      return fail("slug", `"${item.slug}" already exists under ${owner ? `"${owner.slug}"` : "another exam"}. Slugs are unique across the site; pick another.`);
    }
    if (parentSlug && existing && hasChildren.has(existing.id)) {
      return fail("slug", `"${item.slug}" has subtopics of its own, so it can't become a subtopic`);
    }
    topicPlans.push({ item, subjectSlug, parentSlug, existingId: existing?.id ?? null });
  };

  data.subjects.forEach((sub, i) => {
    const path = ["subjects", i];
    const existing = st.subjectBySlug.get(sub.slug);
    const fail = addRow(path, `Subject: ${sub.name}`, sub.slug, Boolean(existing));
    if (subjectSeen.has(sub.slug)) fail("slug", `Subject "${sub.slug}" is listed twice`);
    subjectSeen.add(sub.slug);
    if (existing && sub.kind && existing.kind !== sub.kind) fail("kind", `"${sub.slug}" is already a ${existing.kind} subject; its kind can't change`);
    sub.topics.forEach((tp, j) => {
      planTopic(tp, [...path, "topics", j], sub.slug, null);
      tp.subtopics.forEach((sb, k) => planTopic(sb, [...path, "topics", j, "subtopics", k], sub.slug, tp.slug));
    });
  });
  if (report.errors.length) return;

  // Subjects first, then topics (each parent is written before its subtopics).
  // Existing items keep their place unless the file gives "order"; new ones go at the end.
  const subjectIds = new Map([...st.subjectBySlug.values()].map((x) => [x.slug, x.id]));
  const [{ m: maxSubject }] = await tx.select({ m: max(s.subjects.sortOrder) }).from(s.subjects).where(eq(s.subjects.examId, st.exam.id));
  let nextSubject = (maxSubject ?? -1) + 1;
  for (const sub of data.subjects) {
    const fields = {
      name: sub.name,
      ...(sub.marks !== undefined ? { marks: sub.marks } : {}),
      ...(sub.order !== undefined ? { sortOrder: sub.order } : {}),
    };
    const id = subjectIds.get(sub.slug);
    if (id) await tx.update(s.subjects).set(fields).where(eq(s.subjects.id, id));
    else {
      const [row] = await tx
        .insert(s.subjects)
        .values({ examId: st.exam.id, slug: sub.slug, kind: sub.kind ?? "objective", sortOrder: nextSubject++, ...fields })
        .returning({ id: s.subjects.id });
      subjectIds.set(sub.slug, row.id);
    }
  }
  const topicIds = new Map([...st.topicBySlug.values()].map((t) => [t.slug, t.id]));
  const nextTopic = new Map<string, number>();
  for (const p of topicPlans) {
    const subjectId = subjectIds.get(p.subjectSlug)!;
    const fields = { ...topicColumns(p.item), subjectId, parentId: p.parentSlug ? topicIds.get(p.parentSlug)! : null };
    if (p.existingId) await tx.update(s.topics).set(fields).where(eq(s.topics.id, p.existingId));
    else {
      if (!nextTopic.has(subjectId)) {
        const [{ m }] = await tx.select({ m: max(s.topics.sortOrder) }).from(s.topics).where(eq(s.topics.subjectId, subjectId));
        nextTopic.set(subjectId, (m ?? -1) + 1);
      }
      const sortOrder = p.item.order ?? nextTopic.get(subjectId)!;
      nextTopic.set(subjectId, Math.max(nextTopic.get(subjectId)!, sortOrder) + 1);
      const [row] = await tx
        .insert(s.topics)
        .values({ slug: p.item.slug, isPublished: p.item.published ?? opts.publish, sortOrder, ...fields })
        .returning({ id: s.topics.id });
      topicIds.set(p.item.slug, row.id);
    }
  }
  report.affected.topicSlugs = topicPlans.map((p) => p.item.slug);
}

// ── Entry point ───────────────────────────────────────────────────────────────
// ── Current affairs ───────────────────────────────────────────────────────────
async function importCurrentAffairs(
  tx: Tx,
  data: z.output<typeof currentAffairsFileSchema>,
  opts: ImportOptions,
  report: ImportReport,
  at: At,
) {
  if (data.exam) {
    const [exam] = await tx.select({ id: s.exams.id }).from(s.exams).where(eq(s.exams.slug, data.exam));
    if (!exam) {
      report.errors.push({ line: at(["exam"]), path: "/exam", message: `Unknown exam "${data.exam}"` });
      return;
    }
  }
  const items = data.news.map((n) => ({
    ...n,
    eventDate: (n.event_date ?? data.date)!,
    sourceName: (n.source || data.source)!,
    sourceUrl: n.source_url ?? null,
  }));

  // Already in the database: same title on the same day, or the same source link with a similar title
  // (a link alone isn't enough: one roundup page can be the source of several stories).
  const dates = [...new Set(items.map((n) => n.eventDate))];
  const urls = [...new Set(items.map((n) => n.sourceUrl).filter((u): u is string => Boolean(u)))];
  const existing = await tx
    .select({ title: s.caItems.title, eventDate: s.caItems.eventDate, sourceUrl: s.caItems.sourceUrl })
    .from(s.caItems)
    .where(urls.length ? or(inArray(s.caItems.eventDate, dates), inArray(s.caItems.sourceUrl, urls)) : inArray(s.caItems.eventDate, dates));
  const titleKey = (date: string, title: string) => `${date}::${normalizeQuestion(title)}`;
  const knownTitles = new Set(existing.map((e) => titleKey(e.eventDate, e.title)));
  const seenTitles = new Set<string>();
  const titlesByUrl = (rows: { title: string; sourceUrl: string | null }[]) => {
    const m = new Map<string, string[]>();
    for (const r of rows) if (r.sourceUrl) m.set(r.sourceUrl, [...(m.get(r.sourceUrl) ?? []), normalizeQuestion(r.title)]);
    return m;
  };
  const knownByUrl = titlesByUrl(existing);
  const seenByUrl = new Map<string, string[]>();
  const sameStory = (byUrl: Map<string, string[]>, url: string | null, title: string) =>
    Boolean(url && byUrl.get(url)?.some((t) => similarity(t, normalizeQuestion(title)) >= 0.6));

  const toInsert: (typeof items)[number][] = [];
  items.forEach((n, i) => {
    const path = ["news", i];
    const row: ImportRow = {
      line: at(path),
      path: ptr(path),
      index: i,
      label: clip(n.title),
      context: [
        CA_CATEGORY_LABELS[n.category],
        n.eventDate,
        n.sourceName,
        n.mcqs.length ? `${n.mcqs.length} MCQ${n.mcqs.length === 1 ? "" : "s"}` : "",
      ]
        .filter(Boolean)
        .join(" · "),
      status: "new",
    };
    report.rows.push(row);
    if (opts.publish && !n.sourceUrl) {
      report.errors.push({
        line: at([...path, "source_url"]) ?? at(path),
        path: ptr([...path, "source_url"]),
        message: "source_url is required to publish. Add the link, or untick “Publish right away” to import drafts.",
      });
      row.status = "error";
      return;
    }
    const key = titleKey(n.eventDate, n.title);
    const dupe =
      knownTitles.has(key) || sameStory(knownByUrl, n.sourceUrl, n.title)
        ? "already in Stories"
        : seenTitles.has(key) || sameStory(seenByUrl, n.sourceUrl, n.title)
          ? "repeated in this file"
          : null;
    seenTitles.add(key);
    if (n.sourceUrl) seenByUrl.set(n.sourceUrl, [...(seenByUrl.get(n.sourceUrl) ?? []), normalizeQuestion(n.title)]);
    if (dupe && opts.skipDuplicates) {
      row.status = "duplicate";
      row.note = `Duplicate: ${dupe} (skipped)`;
      return;
    }
    if (dupe) row.note = `Possible duplicate: ${dupe}`;
    toInsert.push(n);
  });
  if (report.errors.length) return;

  if (opts.publish && toInsert.length && data.date && data.date < todayIST()) {
    report.warnings.push({
      line: at(["date"]),
      path: "/date",
      message: `This file is dated ${formatCaWeekday(data.date)}, so its stories go into that day's edition, not today's.`,
    });
  }

  const status = opts.publish ? ("published" as const) : ("draft" as const);
  const publishedAt = opts.publish ? editionPublishedAt(data.date) : null;
  const defaultTags = [data.exam ?? siteConfig.defaultExamSlug];
  for (const n of toInsert) {
    const [item] = await tx
      .insert(s.caItems)
      .values({
        title: n.title,
        summaryMd: n.summary,
        category: n.category,
        examTags: n.tags?.length ? [...new Set(n.tags)] : defaultTags,
        eventDate: n.eventDate,
        sourceName: n.sourceName,
        sourceUrl: n.sourceUrl,
        status,
        createdBy: "admin",
        publishedAt,
      })
      .returning({ id: s.caItems.id });
    if (n.mcqs.length) {
      await tx.insert(s.caQuestions).values(
        n.mcqs.map((m) => ({
          caItemId: item.id,
          questionText: m.question,
          optionA: m.options[0],
          optionB: m.options[1],
          optionC: m.options[2],
          optionD: m.options[3],
          correctOption: m.answer,
          explanation: m.explanation,
          status,
        })),
      );
    }
  }
}

export async function runImport(type: ImportType, text: string, opts: ImportOptions, dryRun: boolean): Promise<ImportReport> {
  const report = emptyReport(type, dryRun);
  if (!text.trim()) {
    report.errors.push({ line: null, path: "", message: "Paste or upload a JSON file." });
    return report;
  }
  if (text.length > MAX_BYTES) {
    report.errors.push({ line: null, path: "", message: "The file is too large (max 5 MB). Split it into smaller files." });
    return report;
  }

  let located: ReturnType<typeof parseJsonWithLines>;
  try {
    located = parseJsonWithLines(text);
  } catch (e) {
    if (e instanceof JsonSyntaxError) {
      report.errors.push({ line: e.line, path: "", message: `Invalid JSON: ${e.message}` });
      return report;
    }
    throw e;
  }
  const at: At = (path) => lineForPath(located.lines, path);
  unknownKeyWarnings(type, located.value, report, at);

  const parsed = IMPORT_SCHEMAS[type].safeParse(located.value);
  if (!parsed.success) {
    rawRows(type, located.value, report, at);
    for (const issue of parsed.error.issues.slice(0, 200)) {
      const label = pathLabel(issue.path);
      const msg = issue.message.startsWith(String(issue.path.at(-1) ?? "")) || !label ? issue.message : `${label}: ${issue.message}`;
      report.errors.push({ line: at(issue.path), path: ptr(issue.path), message: msg });
    }
    return finish(report);
  }

  try {
    await getDb().transaction(async (tx) => {
      if (type === "syllabus") await importSyllabus(tx, parsed.data as z.output<typeof syllabusFileSchema>, opts, report, at);
      else if (type === "questions") await importQuestions(tx, parsed.data as z.output<typeof questionsFileSchema>, opts, report, at);
      else if (type === "pyq") await importPyq(tx, parsed.data as z.output<typeof pyqFileSchema>, opts, report, at);
      else if (type === "descriptive")
        await importDescriptive(tx, parsed.data as z.output<typeof descriptiveFileSchema>, opts, report, at);
      else if (type === "current_affairs")
        await importCurrentAffairs(tx, parsed.data as z.output<typeof currentAffairsFileSchema>, opts, report, at);
      else await importTopics(tx, parsed.data as z.output<typeof topicsFileSchema>, opts, report, at);
      if (report.errors.length || dryRun) throw new Rollback();
    });
    report.committed = true;
  } catch (e) {
    if (!(e instanceof Rollback)) report.errors.push({ line: null, path: "", message: friendlyDbError(e) });
  }
  return finish(report);
}

/** Preview rows straight from the raw JSON, used when the file fails the schema check. */
function rawRows(type: ImportType, value: unknown, report: ImportReport, at: At) {
  if (type === "syllabus") {
    const arr = (x: unknown) => (Array.isArray(x) ? (x as Record<string, unknown>[]) : []);
    const str = (o: Record<string, unknown> | null, k: string) => (o && typeof o[k] === "string" ? (o[k] as string) : "");
    const push = (path: PropertyKey[], label: string, context: string) =>
      report.rows.push({ line: at(path), path: ptr(path), index: report.rows.length, label, context, status: "new" });
    arr((value as Record<string, unknown> | null)?.subjects).forEach((sub, i) => {
      push(["subjects", i], `Subject: ${str(sub, "name") || "(no name)"}`, str(sub, "slug"));
      arr(sub?.topics).forEach((tp, j) => {
        push(["subjects", i, "topics", j], `Topic: ${str(tp, "title") || "(no title)"}`, [str(sub, "slug"), str(tp, "slug")].join(" › "));
        arr(tp?.subtopics).forEach((sb, k) =>
          push(["subjects", i, "topics", j, "subtopics", k], `Subtopic: ${str(sb, "title") || "(no title)"}`, [str(sub, "slug"), str(tp, "slug"), str(sb, "slug")].join(" › ")),
        );
      });
    });
    return;
  }
  const listKey = listKeyOf(type);
  const list = (value as Record<string, unknown> | null)?.[listKey];
  if (!Array.isArray(list)) return;
  list.slice(0, 2000).forEach((item, i) => {
    const o = (item ?? {}) as Record<string, unknown>;
    const str = (k: string) => (typeof o[k] === "string" ? (o[k] as string) : "");
    const label = str("question") || str("prompt") || str("title") || "(no text)";
    const no = typeof o.no === "number" ? `Q${o.no}. ` : "";
    report.rows.push({
      line: at([listKey, i]),
      path: ptr([listKey, i]),
      index: i,
      label: `${no}${clip(label)}`,
      context:
        type === "descriptive"
          ? str("writing_type")
          : type === "current_affairs"
            ? [str("category"), str("event_date")].filter(Boolean).join(" · ")
            : [str("subject"), str("topic") || str("slug")].filter(Boolean).join(" › "),
      status: "new",
    });
  });
}

function finish(report: ImportReport) {
  report.errors.sort((a, b) => (a.line ?? 0) - (b.line ?? 0));
  report.warnings.sort((a, b) => (a.line ?? 0) - (b.line ?? 0));
  // Mark rows that have errors (from schema checks too).
  for (const e of report.errors) {
    const row = report.rows.find((r) => e.path === r.path || e.path.startsWith(`${r.path}/`));
    if (row) row.status = "error";
  }
  for (const r of report.rows) report.counts[r.status]++;
  return report;
}
