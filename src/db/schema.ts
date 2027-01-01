import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { authUsers } from "drizzle-orm/supabase";
import { ITEM_KINDS } from "@/lib/bundle-items";
import type { YearContent } from "@/lib/ca/years/types";

/*
 * Row Level Security, grants, triggers and the storage bucket live in the hand-written
 * migration drizzle/0001_rls_and_functions.sql. Server code uses this schema through Drizzle.
 */

const createdAt = timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = timestamp("updated_at", { withTimezone: true })
  .notNull()
  .defaultNow()
  .$onUpdate(() => new Date());

// ── Enums ────────────────────────────────────────────────────────
export const roleEnum = pgEnum("user_role", ["user", "admin"]);
export const optionEnum = pgEnum("answer_option", ["a", "b", "c", "d"]);
export const questionSourceEnum = pgEnum("question_source", ["manual", "ai", "pyq"]);
export const purchaseStatusEnum = pgEnum("purchase_status", [
  "created",
  "paid",
  "failed",
  "refunded",
]);
/** demo: unlocked through the built-in demo checkout (no money). Remove these before going live. */
export const purchaseMethodEnum = pgEnum("purchase_method", ["razorpay", "manual", "demo"]);
/** How students pay: off (no buying), demo (fake checkout for trying the flow), razorpay (real or test keys). */
export const paymentModeEnum = pgEnum("payment_mode", ["off", "demo", "razorpay"]);
/** objective: MCQ sections (English, GK, Maths). descriptive: its topics are writing types (Essay, Précis…). */
export const subjectKindEnum = pgEnum("subject_kind", ["objective", "descriptive"]);
export const questionTypeEnum = pgEnum("question_type", ["mcq", "descriptive"]);
export const difficultyEnum = pgEnum("difficulty", ["easy", "medium", "hard"]);
export const paperTypeEnum = pgEnum("paper_type", ["objective", "descriptive"]);
export const accessEnum = pgEnum("access_type", ["free", "bundle"]);
export const testKindEnum = pgEnum("test_kind", [
  "full_mock",
  "pyq_full",
  "subject",
  "topic",
  "important",
  "custom",
  "weekly_ca",
]);
/** after_submit = exam mode; per_question = practice mode; user_choice = the student picks on the intro screen. */
export const answerRevealEnum = pgEnum("answer_reveal", ["after_submit", "per_question", "user_choice"]);
export const attemptModeEnum = pgEnum("attempt_mode", ["exam", "practice"]);
export const reportStatusEnum = pgEnum("report_status", ["open", "resolved", "dismissed"]);

export type AnswerOption = (typeof optionEnum.enumValues)[number];
export type QuestionSource = (typeof questionSourceEnum.enumValues)[number];
export type PurchaseStatus = (typeof purchaseStatusEnum.enumValues)[number];
export type PaymentMode = (typeof paymentModeEnum.enumValues)[number];
export type SubjectKind = (typeof subjectKindEnum.enumValues)[number];
export type Difficulty = (typeof difficultyEnum.enumValues)[number];
export type PaperType = (typeof paperTypeEnum.enumValues)[number];
export type TestKind = (typeof testKindEnum.enumValues)[number];
export type AnswerReveal = (typeof answerRevealEnum.enumValues)[number];
export type AttemptMode = (typeof attemptModeEnum.enumValues)[number];
export type FeedbackKind = "suggestion" | "help" | "love";
export type RubricPoint = { point: string; marks: number };

// ── Users ────────────────────────────────────────────────────────
export const profiles = pgTable("profiles", {
  id: uuid("id")
    .primaryKey()
    .references(() => authUsers.id, { onDelete: "cascade" }),
  fullName: text("full_name"),
  role: roleEnum("role").notNull().default("user"),
  createdAt,
  updatedAt,
});

// ── Content ──────────────────────────────────────────────────────
export const exams = pgTable("exams", {
  id: uuid("id").primaryKey().defaultRandom(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  isActive: boolean("is_active").notNull().default(true),
  createdAt,
  updatedAt,
});

export const subjects = pgTable(
  "subjects",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    examId: uuid("exam_id")
      .notNull()
      .references(() => exams.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    /** Unique within the exam. Used by JSON imports ("subject": "general-english"). */
    slug: text("slug").notNull(),
    kind: subjectKindEnum("kind").notNull().default("objective"),
    /** Marks in the objective test, e.g. 50 for General English. Null for the descriptive section. */
    marks: integer("marks"),
    /** Section order: the order of sections in the paper and on the syllabus page. */
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt,
    updatedAt,
  },
  (t) => [
    index("subjects_exam_idx").on(t.examId, t.sortOrder),
    uniqueIndex("subjects_exam_slug_unique").on(t.examId, t.slug),
    check("subjects_marks_check", sql`${t.marks} is null or ${t.marks} between 0 and 1000`),
  ],
);

export const topics = pgTable(
  "topics",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    subjectId: uuid("subject_id")
      .notNull()
      .references(() => subjects.id, { onDelete: "cascade" }),
    /** Set for a subtopic: the topic it sits under (same subject, one level deep). Null for a topic. */
    parentId: uuid("parent_id").references((): AnyPgColumn => topics.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    /** Globally unique: used in URLs and as the key for bulk question import. */
    slug: text("slug").notNull().unique(),
    contentMd: text("content_md").notNull().default(""),
    /** Short note shown on the topic, e.g. "2–4 questions every year". */
    weightageNote: text("weightage_note").notNull().default(""),
    /** False for current-affairs topics: their old PYQ answers may be outdated. */
    isStaticGk: boolean("is_static_gk").notNull().default(true),
    /** Buttons to related pages: see src/lib/topic-links.ts. */
    links: jsonb("links").notNull().default([]),
    sortOrder: integer("sort_order").notNull().default(0),
    isPublished: boolean("is_published").notNull().default(false),
    createdAt,
    updatedAt,
  },
  (t) => [index("topics_subject_idx").on(t.subjectId, t.sortOrder), index("topics_parent_idx").on(t.parentId)],
);

export const topicFiles = pgTable(
  "topic_files",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    topicId: uuid("topic_id")
      .notNull()
      .references(() => topics.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    /** Path inside the private "topic-files" storage bucket. */
    storagePath: text("storage_path").notNull().unique(),
    sizeBytes: integer("size_bytes"),
    createdAt,
  },
  (t) => [index("topic_files_topic_idx").on(t.topicId)],
);

// ── Previous year papers ─────────────────────────────────────────
export const pyqPapers = pgTable(
  "pyq_papers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    examId: uuid("exam_id")
      .notNull()
      .references(() => exams.id, { onDelete: "cascade" }),
    year: smallint("year").notNull(),
    paperType: paperTypeEnum("paper_type").notNull(),
    title: text("title").notNull(),
    examDate: date("exam_date", { mode: "string" }),
    durationMinutes: integer("duration_minutes").notNull(),
    /** As printed on the paper. Null: computed from the questions. */
    totalMarks: numeric("total_marks", { precision: 8, scale: 2, mode: "number" }),
    marksPerQuestion: numeric("marks_per_question", { precision: 5, scale: 2, mode: "number" }).notNull().default(1),
    negativeMark: numeric("negative_mark", { precision: 5, scale: 2, mode: "number" }).notNull().default(0),
    /** Path of the scanned paper in the private "topic-files" bucket (pyq/…). */
    sourcePdfPath: text("source_pdf_path"),
    sourceNote: text("source_note").notNull().default(""),
    /** Follows the bundle: "bundle" while the paper's bundle is on sale, else "free". Set wherever either changes. */
    access: accessEnum("access").notNull().default("free"),
    bundleId: uuid("bundle_id").references(() => bundles.id, { onDelete: "set null" }),
    isPublished: boolean("is_published").notNull().default(false),
    createdAt,
    updatedAt,
  },
  (t) => [
    uniqueIndex("pyq_papers_exam_year_type_unique").on(t.examId, t.year, t.paperType),
    check("pyq_papers_year_check", sql`${t.year} between 1950 and 2100`),
    check("pyq_papers_duration_check", sql`${t.durationMinutes} between 1 and 600`),
    check("pyq_papers_marks_check", sql`${t.marksPerQuestion} > 0 and ${t.negativeMark} >= 0`),
  ],
);

export const questions = pgTable(
  "questions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    topicId: uuid("topic_id")
      .notNull()
      .references(() => topics.id, { onDelete: "cascade" }),
    /**
     * Always the topic's subject: a database trigger sets it from topic_id on every insert/update
     * (the app never needs to pass it). Kept for fast subject-level filters and analysis.
     */
    subjectId: uuid("subject_id")
      .notNull()
      .references(() => subjects.id, { onDelete: "cascade" })
      .$defaultFn(() => sql`null`),
    type: questionTypeEnum("type").notNull().default("mcq"),
    questionText: text("question_text").notNull(),
    optionA: text("option_a").notNull(),
    optionB: text("option_b").notNull(),
    optionC: text("option_c").notNull(),
    optionD: text("option_d").notNull(),
    correctOption: optionEnum("correct_option").notNull(),
    explanationMd: text("explanation_md").notNull().default(""),
    source: questionSourceEnum("source").notNull().default("manual"),
    pyqYear: smallint("pyq_year"),
    difficulty: difficultyEnum("difficulty"),
    /** In the topic's "Important questions" set. */
    isImportant: boolean("is_important").notNull().default(false),
    pyqPaperId: uuid("pyq_paper_id").references(() => pyqPapers.id, { onDelete: "set null" }),
    pyqQuestionNo: integer("pyq_question_no"),
    /** An old current-affairs PYQ whose answer may have changed. Shown with a warning badge. */
    isOutdated: boolean("is_outdated").notNull().default(false),
    isVerified: boolean("is_verified").notNull().default(false),
    isPublished: boolean("is_published").notNull().default(false),
    createdAt,
    updatedAt,
  },
  (t) => [
    index("questions_topic_idx").on(t.topicId),
    index("questions_subject_idx").on(t.subjectId),
    index("questions_filters_idx").on(t.source, t.isVerified, t.isPublished),
    index("questions_important_idx").on(t.topicId).where(sql`${t.isImportant}`),
    uniqueIndex("questions_pyq_no_unique")
      .on(t.pyqPaperId, t.pyqQuestionNo)
      .where(sql`${t.pyqPaperId} is not null and ${t.pyqQuestionNo} is not null`),
    check(
      "questions_pyq_year_check",
      sql`${t.pyqYear} is null or (${t.pyqYear} between 1950 and 2100)`,
    ),
  ],
);

// ── Commerce ─────────────────────────────────────────────────────
export const bundles = pgTable("bundles", {
  id: uuid("id").primaryKey().defaultRandom(),
  examId: uuid("exam_id")
    .notNull()
    .references(() => exams.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  description: text("description").notNull().default(""),
  /** Whole rupees. Razorpay amounts are computed as price_inr * 100 paise. */
  priceInr: integer("price_inr").notNull(),
  /** Optional "was" price in whole rupees, shown struck through with a "Save X%" badge. */
  compareAtInr: integer("compare_at_inr"),
  /** How the pack looks on the site (label, icon, colour, animation): see src/lib/bundle-look.ts. Never affects price or access. */
  look: jsonb("look").notNull().default({}),
  isActive: boolean("is_active").notNull().default(true),
  createdAt,
  updatedAt,
}, (t) => [check("bundles_price_check", sql`${t.priceInr} >= 1`)]);

/**
 * What a bundle holds besides previous papers, which have their own bundle_id: see src/lib/bundle-items.ts.
 * The key allows an item in one bundle only, as with papers. It is paid while its bundle is on sale.
 */
export const bundleItems = pgTable(
  "bundle_items",
  {
    kind: text("kind", { enum: ITEM_KINDS }).notNull(),
    ref: text("ref").notNull().default(""),
    bundleId: uuid("bundle_id")
      .notNull()
      .references(() => bundles.id, { onDelete: "cascade" }),
    createdAt,
  },
  (t) => [primaryKey({ columns: [t.kind, t.ref] }), index("bundle_items_bundle_idx").on(t.bundleId)],
);

export const purchases = pgTable(
  "purchases",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    bundleId: uuid("bundle_id")
      .notNull()
      .references(() => bundles.id, { onDelete: "restrict" }),
    method: purchaseMethodEnum("method").notNull().default("razorpay"),
    razorpayOrderId: text("razorpay_order_id").unique(),
    razorpayPaymentId: text("razorpay_payment_id").unique(),
    status: purchaseStatusEnum("status").notNull().default("created"),
    /** Paise, as charged. */
    amount: integer("amount").notNull().default(0),
    note: text("note"),
    createdAt,
    updatedAt,
  },
  (t) => [
    index("purchases_user_idx").on(t.userId, t.status),
    // At most one paid purchase per user per bundle.
    uniqueIndex("purchases_one_paid_per_bundle")
      .on(t.userId, t.bundleId)
      .where(sql`${t.status} = 'paid'`),
  ],
);

// ── Tests ────────────────────────────────────────────────────────
export const tests = pgTable(
  "tests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    examId: uuid("exam_id")
      .notNull()
      .references(() => exams.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    durationMinutes: integer("duration_minutes").notNull(),
    marksPerQuestion: numeric("marks_per_question", { precision: 5, scale: 2, mode: "number" })
      .notNull()
      .default(1),
    negativeMark: numeric("negative_mark", { precision: 5, scale: 2, mode: "number" })
      .notNull()
      .default(0),
    isFree: boolean("is_free").notNull().default(true),
    bundleId: uuid("bundle_id").references(() => bundles.id, { onDelete: "set null" }),
    kind: testKindEnum("kind").notNull().default("full_mock"),
    /** Subject mocks (and generated subject/topic mocks). */
    subjectId: uuid("subject_id").references(() => subjects.id, { onDelete: "set null" }),
    /** Topic mocks and important-question sets. */
    topicId: uuid("topic_id").references(() => topics.id, { onDelete: "set null" }),
    pyqPaperId: uuid("pyq_paper_id").references(() => pyqPapers.id, { onDelete: "set null" }),
    answerReveal: answerRevealEnum("answer_reveal").notNull().default("after_submit"),
    /** Group questions by subject in the runner and the results. */
    sectioned: boolean("sectioned").notNull().default(false),
    shuffleQuestions: boolean("shuffle_questions").notNull().default(false),
    shuffleOptions: boolean("shuffle_options").notNull().default(false),
    instructionsMd: text("instructions_md").notNull().default(""),
    /** Set for tests a student generated for themselves (custom, quick topic mocks, retake-wrong). Private. */
    ownerId: uuid("owner_id").references(() => profiles.id, { onDelete: "cascade" }),
    sortOrder: integer("sort_order").notNull().default(0),
    isPublished: boolean("is_published").notNull().default(false),
    createdAt,
    updatedAt,
  },
  (t) => [
    index("tests_exam_idx").on(t.examId, t.sortOrder),
    index("tests_kind_idx").on(t.kind, t.isPublished),
    index("tests_owner_idx").on(t.ownerId).where(sql`${t.ownerId} is not null`),
    uniqueIndex("tests_one_per_pyq_paper").on(t.pyqPaperId).where(sql`${t.pyqPaperId} is not null`),
    check("tests_duration_check", sql`${t.durationMinutes} between 1 and 600`),
    check("tests_marks_check", sql`${t.marksPerQuestion} > 0 and ${t.negativeMark} >= 0`),
  ],
);

export const testQuestions = pgTable(
  "test_questions",
  {
    testId: uuid("test_id")
      .notNull()
      .references(() => tests.id, { onDelete: "cascade" }),
    questionId: uuid("question_id")
      .notNull()
      // "no action" (checked at end of statement) so cascades from tests/attempts work.
      .references(() => questions.id),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (t) => [
    primaryKey({ columns: [t.testId, t.questionId] }),
    index("test_questions_order_idx").on(t.testId, t.sortOrder),
  ],
);

export const attempts = pgTable(
  "attempts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    testId: uuid("test_id")
      .notNull()
      .references(() => tests.id, { onDelete: "cascade" }),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    /** started_at + duration, fixed at start so the timer survives refreshes and test edits. */
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    submittedAt: timestamp("submitted_at", { withTimezone: true }),
    score: numeric("score", { precision: 8, scale: 2, mode: "number" }),
    maxScore: numeric("max_score", { precision: 8, scale: 2, mode: "number" }),
    correct: integer("correct"),
    wrong: integer("wrong"),
    unanswered: integer("unanswered"),
    /** exam: answers after submit. practice: answer + explanation after each question. */
    mode: attemptModeEnum("mode").notNull().default("exam"),
    /** Per-attempt order when the test shuffles: question ids, and option order per question ("cadb"). */
    layout: jsonb("layout").$type<{ questions?: string[]; options?: Record<string, string> }>(),
  },
  (t) => [
    index("attempts_user_idx").on(t.userId, t.startedAt),
    index("attempts_test_idx").on(t.testId),
    // One in-progress attempt per user per test.
    uniqueIndex("attempts_one_open_per_test")
      .on(t.userId, t.testId)
      .where(sql`${t.submittedAt} is null`),
  ],
);

export const attemptAnswers = pgTable(
  "attempt_answers",
  {
    attemptId: uuid("attempt_id")
      .notNull()
      .references(() => attempts.id, { onDelete: "cascade" }),
    questionId: uuid("question_id")
      .notNull()
      // "no action" (checked at end of statement) so cascades from tests/attempts work.
      .references(() => questions.id),
    selectedOption: optionEnum("selected_option"),
    isMarkedForReview: boolean("is_marked_for_review").notNull().default(false),
    /** Seconds spent on the question so far (reported by the runner with each autosave). */
    timeSpentSeconds: integer("time_spent_seconds").notNull().default(0),
    /** Practice mode: when the answer was checked. The answer is locked from then on. */
    revealedAt: timestamp("revealed_at", { withTimezone: true }),
    updatedAt,
  },
  (t) => [primaryKey({ columns: [t.attemptId, t.questionId] })],
);

/** "Report an error in this question", reviewed by admins. */
export const questionReports = pgTable(
  "question_reports",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    questionId: uuid("question_id")
      .notNull()
      .references(() => questions.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    attemptId: uuid("attempt_id").references(() => attempts.id, { onDelete: "set null" }),
    reason: text("reason").notNull(),
    message: text("message").notNull().default(""),
    status: reportStatusEnum("status").notNull().default("open"),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    createdAt,
  },
  (t) => [index("question_reports_status_idx").on(t.status, t.createdAt)],
);

/** Letters from the /feedback page: suggestions, help requests and kind words, with an optional star rating. */
export const feedback = pgTable(
  "feedback",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Null when sent signed out. */
    userId: uuid("user_id").references(() => profiles.id, { onDelete: "cascade" }),
    kind: text("kind").$type<FeedbackKind>().notNull(),
    rating: smallint("rating"),
    message: text("message").notNull().default(""),
    /** What they signed the letter with; empty if they left it blank. */
    name: text("name").notNull().default(""),
    /** Where to reply: the account email, or whatever a signed-out visitor chose to leave. */
    email: text("email"),
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt,
  },
  (t) => [
    index("feedback_created_idx").on(t.createdAt.desc()),
    index("feedback_user_idx").on(t.userId, t.createdAt),
    check("feedback_rating_check", sql`${t.rating} is null or ${t.rating} between 1 and 5`),
    check("feedback_not_empty_check", sql`${t.rating} is not null or ${t.message} <> ''`),
  ],
);

// ── Descriptive test ─────────────────────────────────────────────
/** A question of the descriptive test. Its topic is a writing type (a topic under the descriptive subject). */
export const descriptiveQuestions = pgTable(
  "descriptive_questions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    examId: uuid("exam_id")
      .notNull()
      .references(() => exams.id, { onDelete: "cascade" }),
    topicId: uuid("topic_id")
      .notNull()
      .references(() => topics.id, { onDelete: "cascade" }),
    pyqPaperId: uuid("pyq_paper_id").references(() => pyqPapers.id, { onDelete: "set null" }),
    pyqQuestionNo: integer("pyq_question_no"),
    promptMd: text("prompt_md").notNull(),
    /** The passage for précis / comprehension / translation. */
    passageMd: text("passage_md").notNull().default(""),
    instructionsMd: text("instructions_md").notNull().default(""),
    wordLimit: integer("word_limit"),
    marks: numeric("marks", { precision: 5, scale: 2, mode: "number" }).notNull().default(10),
    suggestedMinutes: integer("suggested_minutes"),
    modelAnswerMd: text("model_answer_md").notNull().default(""),
    rubric: jsonb("rubric").$type<RubricPoint[]>().notNull().default([]),
    isImportant: boolean("is_important").notNull().default(false),
    isPublished: boolean("is_published").notNull().default(false),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt,
    updatedAt,
  },
  (t) => [
    index("descriptive_questions_topic_idx").on(t.topicId, t.sortOrder),
    uniqueIndex("descriptive_questions_pyq_no_unique")
      .on(t.pyqPaperId, t.pyqQuestionNo)
      .where(sql`${t.pyqPaperId} is not null and ${t.pyqQuestionNo} is not null`),
    check("descriptive_questions_marks_check", sql`${t.marks} > 0`),
    check("descriptive_questions_word_limit_check", sql`${t.wordLimit} is null or ${t.wordLimit} between 1 and 5000`),
  ],
);

/** How to write each type: structure, do's and don'ts, common mistakes, an annotated sample. */
export const writingGuides = pgTable(
  "writing_guides",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    topicId: uuid("topic_id")
      .notNull()
      .references(() => topics.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    contentMd: text("content_md").notNull().default(""),
    sortOrder: integer("sort_order").notNull().default(0),
    isPublished: boolean("is_published").notNull().default(false),
    createdAt,
    updatedAt,
  },
  (t) => [index("writing_guides_topic_idx").on(t.topicId, t.sortOrder)],
);

/** A student's written answer. Standalone practice, or one box of a timed descriptive paper (test_attempt_id). */
export const descriptiveAttempts = pgTable(
  "descriptive_attempts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    descriptiveQuestionId: uuid("descriptive_question_id")
      .notNull()
      .references(() => descriptiveQuestions.id, { onDelete: "cascade" }),
    testAttemptId: uuid("test_attempt_id").references(() => attempts.id, { onDelete: "cascade" }),
    answerText: text("answer_text").notNull().default(""),
    wordCount: integer("word_count").notNull().default(0),
    timeSpentSeconds: integer("time_spent_seconds").notNull().default(0),
    /** Indexes of the rubric points the student ticked when self-evaluating. */
    rubricChecks: jsonb("rubric_checks").$type<number[]>().notNull().default([]),
    selfScore: numeric("self_score", { precision: 6, scale: 2, mode: "number" }),
    /** Null while drafting. Model answer and rubric are shown only after submit. */
    submittedAt: timestamp("submitted_at", { withTimezone: true }),
    createdAt,
    updatedAt,
  },
  (t) => [
    index("descriptive_attempts_user_idx").on(t.userId, t.updatedAt),
    uniqueIndex("descriptive_attempts_one_per_paper_question")
      .on(t.testAttemptId, t.descriptiveQuestionId)
      .where(sql`${t.testAttemptId} is not null`),
    uniqueIndex("descriptive_attempts_one_draft")
      .on(t.userId, t.descriptiveQuestionId)
      .where(sql`${t.submittedAt} is null and ${t.testAttemptId} is null`),
  ],
);

// ── Progress & settings ──────────────────────────────────────────
export const topicProgress = pgTable(
  "topic_progress",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    topicId: uuid("topic_id")
      .notNull()
      .references(() => topics.id, { onDelete: "cascade" }),
    completed: boolean("completed").notNull().default(false),
    updatedAt,
  },
  (t) => [primaryKey({ columns: [t.userId, t.topicId] })],
);

/** Single row (id = 1) of admin-editable site copy. */
export const siteSettings = pgTable(
  "site_settings",
  {
    id: smallint("id").primaryKey().default(1),
    keyDatesMd: text("key_dates_md").notNull().default(""),
    announcement: text("announcement").notNull().default(""),
    announcementActive: boolean("announcement_active").notNull().default(false),
    paymentMode: paymentModeEnum("payment_mode").notNull().default("razorpay"),
    /** Home page wording. A missing field shows the built-in text: see src/lib/home-copy.ts. */
    homeCopy: jsonb("home_copy").notNull().default({}),
    /** What the announcement shows, its link and its last day: see src/lib/banner.ts. */
    banner: jsonb("banner").notNull().default({}),
    updatedAt,
  },
  (t) => [check("site_settings_singleton", sql`${t.id} = 1`)],
);

/** Policy pages edited in Admin → Policies. No row: the built-in text in src/lib/legal/defaults.ts shows. */
export const policies = pgTable("policies", {
  /** One of POLICY_SLUGS: "terms", "privacy"… */
  slug: text("slug").primaryKey(),
  intro: text("intro").notNull(),
  bodyMd: text("body_md").notNull(),
  /** Shown on the page as "Last updated". */
  updatedAt,
});

/**
 * Changes made in Admin → Constitution. An empty field shows the built-in version (src/lib/constitution), so a row
 * only holds what an admin wrote.
 */
export const constitutionEdits = pgTable("constitution_edits", {
  /** As printed: "21A". */
  articleId: text("article_id").primaryKey(),
  gist: text("gist").notNull().default(""),
  keys: text("keys").notNull().default(""),
  tip: text("tip").notNull().default(""),
  note: text("note").notNull().default(""),
  /** Replaces the official text, one line per clause; two spaces of indent per level. */
  bodyText: text("body_text").notNull().default(""),
  updatedAt,
});

/**
 * Changes made in Admin → Space & Missiles: one row per entry an admin edited, hid or added. Entries without a row show
 * the built-in version (src/lib/guides/space/content.ts). `guide` leaves room for the next special topic.
 */
export const guideEntries = pgTable(
  "guide_entries",
  {
    guide: text("guide").notNull(),
    id: text("id").notNull(),
    content: jsonb("content").notNull(),
    isHidden: boolean("is_hidden").notNull().default(false),
    createdAt,
    updatedAt,
  },
  (t) => [primaryKey({ columns: [t.guide, t.id] })],
);

// ── Current affairs ──────────────────────────────────────────────
/*
 * Pipeline: ca_sources (RSS feeds) → ca_raw_items (one row per feed entry, de-duplicated by guid)
 * → AI triage → ca_items + ca_questions as drafts → admin review → published.
 * Nothing is ever auto-published except the weekly digest, which only collects published items.
 */
export const caSourceTypeEnum = pgEnum("ca_source_type", ["rss", "manual"]);
export const caCategoryEnum = pgEnum("ca_category", [
  "national",
  "kerala",
  "international",
  "economy",
  "science_tech",
  "awards",
  "sports",
  "appointments",
  "schemes",
  "defence",
  "environment",
  "days_events",
]);
export const caItemStatusEnum = pgEnum("ca_item_status", ["draft", "published", "rejected"]);
export const caCreatedByEnum = pgEnum("ca_created_by", ["ai", "admin"]);
export const caQuestionStatusEnum = pgEnum("ca_question_status", ["draft", "published"]);

export type CaCategory = (typeof caCategoryEnum.enumValues)[number];

export const caSources = pgTable("ca_sources", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  type: caSourceTypeEnum("type").notNull().default("rss"),
  url: text("url"),
  isActive: boolean("is_active").notNull().default(true),
  /** Shown with every item from this source, e.g. "Summarised from Press Information Bureau releases". */
  attributionText: text("attribution_text").notNull().default(""),
  /** Government sources (PIB etc.) may be quoted; others are only ever summarised in our own words. */
  isGovernment: boolean("is_government").notNull().default(false),
  lastFetchedAt: timestamp("last_fetched_at", { withTimezone: true }),
  lastError: text("last_error"),
  createdAt,
  updatedAt,
});

export const caRawItems = pgTable(
  "ca_raw_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sourceId: uuid("source_id")
      .notNull()
      .references(() => caSources.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    link: text("link"),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    /** The feed's own short description (trimmed). Admin-only; never shown publicly. */
    rawSummary: text("raw_summary").notNull().default(""),
    fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull().defaultNow(),
    guid: text("guid").notNull().unique(),
    /** AI triage bookkeeping: makes the daily job idempotent and resumable. */
    attempts: smallint("attempts").notNull().default(0),
    processedAt: timestamp("processed_at", { withTimezone: true }),
    aiRelevant: boolean("ai_relevant"),
    aiReason: text("ai_reason"),
    lastError: text("last_error"),
  },
  (t) => [index("ca_raw_items_pending_idx").on(t.processedAt, t.attempts)],
);

export const caItems = pgTable(
  "ca_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    rawItemId: uuid("raw_item_id")
      .unique()
      .references(() => caRawItems.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    /** 3–5 lines in our own words. */
    summaryMd: text("summary_md").notNull(),
    category: caCategoryEnum("category").notNull(),
    examTags: text("exam_tags").array().notNull().default(sql`'{}'::text[]`),
    eventDate: date("event_date", { mode: "string" }).notNull(),
    sourceName: text("source_name").notNull(),
    sourceUrl: text("source_url"),
    status: caItemStatusEnum("status").notNull().default("draft"),
    createdBy: caCreatedByEnum("created_by").notNull().default("admin"),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    createdAt,
    updatedAt,
  },
  (t) => [
    index("ca_items_feed_idx").on(t.status, t.eventDate),
    index("ca_items_category_idx").on(t.category, t.status),
  ],
);

export const caQuestions = pgTable(
  "ca_questions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    caItemId: uuid("ca_item_id")
      .notNull()
      .references(() => caItems.id, { onDelete: "cascade" }),
    questionText: text("question_text").notNull(),
    optionA: text("option_a").notNull(),
    optionB: text("option_b").notNull(),
    optionC: text("option_c").notNull(),
    optionD: text("option_d").notNull(),
    correctOption: optionEnum("correct_option").notNull(),
    explanation: text("explanation").notNull().default(""),
    status: caQuestionStatusEnum("status").notNull().default("draft"),
    /** The copy in the main question bank, made when a weekly quiz uses this question. */
    questionId: uuid("question_id")
      .unique()
      .references(() => questions.id, { onDelete: "set null" }),
    createdAt,
    updatedAt,
  },
  (t) => [index("ca_questions_item_idx").on(t.caItemId)],
);

export const caWeeklyDigests = pgTable(
  "ca_weekly_digests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Monday (IST) */
    weekStart: date("week_start", { mode: "string" }).notNull().unique(),
    /** Sunday (IST) */
    weekEnd: date("week_end", { mode: "string" }).notNull(),
    title: text("title").notNull(),
    slug: text("slug").notNull().unique(),
    isPublished: boolean("is_published").notNull().default(false),
    testId: uuid("test_id").references(() => tests.id, { onDelete: "set null" }),
    pdfPath: text("pdf_path"),
    itemCount: integer("item_count").notNull().default(0),
    createdAt,
    updatedAt,
  },
  (t) => [check("ca_weekly_digests_range", sql`${t.weekEnd} = ${t.weekStart} + 6`)],
);

/** The year-end edition (/current-affairs/year/2026), uploaded as JSON in Admin → Current affairs → Year-end edition. */
export const caYearEditions = pgTable(
  "ca_year_editions",
  {
    year: smallint("year").primaryKey(),
    content: jsonb("content").$type<YearContent>().notNull(),
    isPublished: boolean("is_published").notNull().default(false),
    createdAt,
    updatedAt,
  },
  (t) => [check("ca_year_editions_year", sql`${t.year} between 2000 and 2100`)],
);

export const caBookmarks = pgTable(
  "ca_bookmarks",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    caItemId: uuid("ca_item_id")
      .notNull()
      .references(() => caItems.id, { onDelete: "cascade" }),
    createdAt,
  },
  (t) => [primaryKey({ columns: [t.userId, t.caItemId] })],
);

/** One row per cron run (daily ingestion or weekly digest): what happened and what failed. */
export const caJobRuns = pgTable(
  "ca_job_runs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    job: text("job").notNull(),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    ok: boolean("ok"),
    stats: jsonb("stats").$type<Record<string, unknown>>().notNull().default({}),
    errors: jsonb("errors").$type<string[]>().notNull().default([]),
  },
  (t) => [index("ca_job_runs_recent_idx").on(t.job, t.startedAt)],
);

// ── Audit log ────────────────────────────────────────────────────
/**
 * Append-only record of who did what: sign-ins, student actions, every admin change, payments and
 * scheduled jobs. Server-only (RLS on, no grants). actor_id has no foreign key on purpose: the history
 * must survive a deleted account, so the email is copied in as well.
 */
export const auditLogs = pgTable(
  "audit_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    createdAt,
    actorId: uuid("actor_id"),
    actorEmail: text("actor_email"),
    /** auth | student | admin | payment | system */
    category: text("category").$type<AuditCategory>().notNull(),
    /** Dotted name, e.g. "auth.sign_in", "admin.topic.delete". */
    action: text("action").notNull(),
    targetType: text("target_type"),
    targetId: text("target_id"),
    summary: text("summary").notNull().default(""),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
    ok: boolean("ok").notNull().default(true),
    ip: text("ip"),
    userAgent: text("user_agent"),
  },
  (t) => [
    index("audit_logs_created_idx").on(t.createdAt.desc()),
    index("audit_logs_actor_idx").on(t.actorId, t.createdAt.desc()),
    index("audit_logs_category_idx").on(t.category, t.createdAt.desc()),
    index("audit_logs_target_idx").on(t.targetType, t.targetId),
  ],
);

export const AUDIT_CATEGORIES = ["auth", "student", "admin", "payment", "system"] as const;
export type AuditCategory = (typeof AUDIT_CATEGORIES)[number];
export type AuditLog = typeof auditLogs.$inferSelect;

export type Exam = typeof exams.$inferSelect;
export type Subject = typeof subjects.$inferSelect;
export type Topic = typeof topics.$inferSelect;
export type TopicFile = typeof topicFiles.$inferSelect;
export type Question = typeof questions.$inferSelect;
export type NewQuestion = typeof questions.$inferInsert;
export type Test = typeof tests.$inferSelect;
export type Bundle = typeof bundles.$inferSelect;
export type Purchase = typeof purchases.$inferSelect;
export type Attempt = typeof attempts.$inferSelect;
export type AttemptAnswer = typeof attemptAnswers.$inferSelect;
export type SiteSettings = typeof siteSettings.$inferSelect;
export type CaSource = typeof caSources.$inferSelect;
export type CaRawItem = typeof caRawItems.$inferSelect;
export type CaItem = typeof caItems.$inferSelect;
export type CaQuestion = typeof caQuestions.$inferSelect;
export type CaWeeklyDigest = typeof caWeeklyDigests.$inferSelect;
export type PyqPaper = typeof pyqPapers.$inferSelect;
export type DescriptiveQuestion = typeof descriptiveQuestions.$inferSelect;
export type WritingGuide = typeof writingGuides.$inferSelect;
export type DescriptiveAttempt = typeof descriptiveAttempts.$inferSelect;
export type QuestionReport = typeof questionReports.$inferSelect;
export type Feedback = typeof feedback.$inferSelect;
