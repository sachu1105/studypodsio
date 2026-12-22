import { z } from "zod";
import { CA_CATEGORIES, type CaCategoryKey } from "@/lib/ca/constants";
import { parseAnswer } from "@/lib/import/text";

/*
 * The JSON import formats (syllabus, questions, PYQ paper, descriptive, topic notes, current affairs). Shared by the
 * importer, the exporter (same format, so backups re-import) and the "Download template" buttons.
 */

export const IMPORT_TYPES = ["syllabus", "questions", "pyq", "descriptive", "topics", "current_affairs"] as const;
export type ImportType = (typeof IMPORT_TYPES)[number];

/** Current affairs is import-only: the Stories list is where news is managed. */
export const EXPORT_TYPES = ["syllabus", "questions", "pyq", "descriptive", "topics"] as const satisfies readonly ImportType[];
export type ExportType = (typeof EXPORT_TYPES)[number];

export const IMPORT_TYPE_LABELS: Record<ImportType, { label: string; hint: string; file: string }> = {
  syllabus: { label: "Syllabus", hint: "Subjects, topics and optional subtopics, with their notes.", file: "syllabus.json" },
  questions: { label: "Topic questions", hint: "MCQs for each topic's quick check. Mark the key ones important.", file: "questions.json" },
  pyq: { label: "Full PYQ paper", hint: "Creates the paper, its questions and the full timed test.", file: "pyq-2024-objective.json" },
  descriptive: { label: "Descriptive", hint: "A descriptive paper, or writing-type questions without a paper.", file: "descriptive.json" },
  topics: { label: "Topic notes", hint: "Create or update topics and their notes.", file: "topics.json" },
  current_affairs: { label: "Current affairs", hint: "A day's news items, with optional MCQs.", file: "current-affairs.json" },
};

const slug = z
  .string({ message: "must be a slug" })
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "must be a slug: lowercase letters, numbers and hyphens");

const text = (max: number, what = "text") =>
  z.string({ message: `must be ${what}` }).trim().max(max, `is too long (max ${max} characters)`);
const required = (max: number, what: string) => text(max, what).min(1, `${what} is required`);

const answer = z
  .union([z.string(), z.number()], { message: "answer must be A, B, C or D (or 0–3)" })
  .transform((v, ctx) => {
    const a = parseAnswer(v);
    if (!a) {
      ctx.addIssue({ code: "custom", message: "answer must be A, B, C or D (or 0–3)" });
      return z.NEVER;
    }
    return a;
  });

const options = z
  .array(required(1000, "an option"), { message: "options must be a list of 4 strings" })
  .length(4, "options must have exactly 4 entries (A, B, C, D)")
  .superRefine((opts, ctx) => {
    if (opts.length === 4 && new Set(opts.map((o) => o.toLowerCase())).size < 4) {
      ctx.addIssue({ code: "custom", message: "two options are identical" });
    }
  });

const year = z.number({ message: "year must be a number" }).int().min(1950, "year looks wrong").max(2100, "year looks wrong");
const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "must be a date like 2024-03-17")
  .refine((v) => !Number.isNaN(Date.parse(v)), "is not a valid date");
const difficulty = z.enum(["easy", "medium", "hard"], { message: "difficulty must be easy, medium or hard" });

const mcqFields = {
  /** Optional when the topic already exists: topic slugs are unique, so the subject is looked up. */
  subject: slug.optional(),
  topic: slug,
  question: required(5000, "question"),
  options,
  answer,
  explanation: text(10000).optional().default(""),
  difficulty: difficulty.nullish(),
  important: z.boolean({ message: "important must be true or false" }).optional().default(false),
  outdated: z.boolean({ message: "outdated must be true or false" }).optional().default(false),
};

export const questionItemSchema = z.object({
  ...mcqFields,
  source: z.enum(["manual", "ai", "pyq"], { message: "source must be manual, ai or pyq" }).optional().default("manual"),
  pyq_year: year.nullish(),
});

export const questionsFileSchema = z.object({
  exam: slug,
  questions: z.array(questionItemSchema, { message: "questions must be a list" }).min(1, "questions is empty").max(2000, "import at most 2000 questions at a time"),
});

const paperBase = {
  year,
  title: required(300, "title"),
  exam_date: isoDate.nullish(),
  duration_minutes: z.number({ message: "duration_minutes must be a number" }).int().min(1).max(600),
  total_marks: z.number().positive().max(10000).nullish(),
  access: z.enum(["free", "bundle"], { message: "access must be free or bundle" }).optional().default("free"),
  bundle: z.string().trim().max(200).nullish(),
  source_note: text(500).optional().default(""),
  published: z.boolean().optional().default(true),
};

export const pyqItemSchema = z.object({ no: z.number({ message: "no must be a number" }).int().min(1).max(1000), ...mcqFields });

export const pyqFileSchema = z.object({
  exam: slug,
  paper: z.object({
    ...paperBase,
    type: z.literal("objective", { message: 'type must be "objective" (use the Descriptive import for descriptive papers)' }),
    marks_per_question: z.number().positive().max(100).optional().default(1),
    negative_mark: z.number().min(0).max(100).optional().default(0),
  }),
  questions: z.array(pyqItemSchema).min(1, "questions is empty").max(500),
});

const rubricPoint = z.object({
  point: required(500, "point"),
  marks: z.number({ message: "marks must be a number" }).positive().max(100),
});

export const descriptiveItemSchema = z.object({
  no: z.number().int().min(1).max(100).nullish(),
  writing_type: slug,
  prompt: required(5000, "prompt"),
  passage: text(20000).optional().default(""),
  instructions: text(5000).optional().default(""),
  word_limit: z.number().int().min(1).max(5000).nullish(),
  marks: z.number({ message: "marks must be a number" }).positive().max(200),
  suggested_minutes: z.number().int().min(1).max(300).nullish(),
  model_answer: text(30000).optional().default(""),
  rubric: z.array(rubricPoint).max(30).optional().default([]),
  important: z.boolean().optional().default(false),
  published: z.boolean().optional().default(true),
});

export const descriptiveFileSchema = z
  .object({
    exam: slug,
    paper: z
      .object({
        ...paperBase,
        type: z.literal("descriptive", { message: 'type must be "descriptive"' }),
      })
      .nullish(),
    questions: z.array(descriptiveItemSchema).min(1, "questions is empty").max(500),
  })
  .superRefine((v, ctx) => {
    if (!v.paper) return;
    v.questions.forEach((q, i) => {
      if (!q.no) ctx.addIssue({ code: "custom", path: ["questions", i, "no"], message: "no is required for questions in a paper" });
    });
  });

export const topicItemSchema = z.object({
  subject: slug,
  /** Slug of the topic this one sits under, making it a subtopic. */
  parent: slug.optional(),
  slug,
  title: required(200, "title"),
  content_md: text(200_000).optional(),
  weightage_note: text(200).optional(),
  is_static_gk: z.boolean().optional(),
  order: z.number().int().min(0).max(1000).optional(),
  published: z.boolean().optional(),
});

export const topicsFileSchema = z.object({
  exam: slug,
  topics: z.array(topicItemSchema).min(1, "topics is empty").max(500),
});

// ── Syllabus: subjects → topics → optional subtopics ──────────────────────────
const topicFields = {
  slug,
  title: required(200, "title"),
  content_md: text(200_000).optional(),
  weightage_note: text(200).optional(),
  is_static_gk: z.boolean().optional(),
  order: z.number().int().min(0).max(1000).optional(),
  published: z.boolean().optional(),
};
export const syllabusSubtopicSchema = z.object(topicFields);
export const syllabusTopicSchema = z.object({ ...topicFields, subtopics: z.array(syllabusSubtopicSchema).max(200).optional().default([]) });
export const syllabusSubjectSchema = z.object({
  slug,
  name: required(200, "name"),
  kind: z.enum(["objective", "descriptive"], { message: "kind must be objective or descriptive" }).optional(),
  marks: z.number().int().min(0).max(1000).nullish(),
  order: z.number().int().min(0).max(1000).optional(),
  topics: z.array(syllabusTopicSchema).max(500).optional().default([]),
});
export const syllabusFileSchema = z.object({
  exam: slug,
  subjects: z.array(syllabusSubjectSchema, { message: "subjects must be a list" }).min(1, "subjects is empty").max(100),
});

// ── Current affairs: one file per day (or any batch) of news items ───────────
const CA_CATEGORY_ALIASES: Record<string, CaCategoryKey> = {
  india: "national",
  world: "international",
  economic: "economy",
  science: "science_tech",
  science_and_tech: "science_tech",
  science_and_technology: "science_tech",
  technology: "science_tech",
  award: "awards",
  appointment: "appointments",
  scheme: "schemes",
  sport: "sports",
  days: "days_events",
  important_days: "days_events",
  events: "days_events",
};

/** Accepts the category keys, plus friendly spellings like "Science & Tech" or "important-days". */
const caCategory = z.string({ message: "category is required" }).transform((v, ctx) => {
  const key = v.trim().toLowerCase().replace(/&/g, "and").replace(/[\s-]+/g, "_");
  const hit = (CA_CATEGORIES as readonly string[]).includes(key) ? (key as CaCategoryKey) : CA_CATEGORY_ALIASES[key];
  if (!hit) {
    ctx.addIssue({ code: "custom", message: `category "${v}" is not one of: ${CA_CATEGORIES.join(", ")}` });
    return z.NEVER;
  }
  return hit;
});

const httpUrl = z
  .string({ message: "source_url must be a link" })
  .trim()
  .max(2000, "source_url is too long")
  .refine((v) => /^https?:\/\/\S+$/i.test(v) && URL.canParse(v), "source_url must be a full link starting with https://");

export const caMcqSchema = z.object({
  question: required(1000, "question"),
  options: z
    .array(required(300, "an option"), { message: "options must be a list of 4 strings" })
    .length(4, "options must have exactly 4 entries (A, B, C, D)")
    .superRefine((opts, ctx) => {
      if (opts.length === 4 && new Set(opts.map((o) => o.toLowerCase())).size < 4) {
        ctx.addIssue({ code: "custom", message: "two options are identical" });
      }
    }),
  answer,
  explanation: text(2000).optional().default(""),
});

export const caNewsItemSchema = z.object({
  title: required(300, "title").min(5, "title is too short"),
  /** 3–5 lines in our own words. Markdown: **bold** works. */
  summary: required(1500, "summary").min(20, "summary is too short: write 3–5 lines"),
  category: caCategory,
  /** Defaults to the file's "date". */
  event_date: isoDate.optional(),
  /** Defaults to the file's "source". */
  source: text(120).optional(),
  source_url: z.union([z.literal("").transform(() => null), httpUrl]).nullish(),
  /** Exam slugs this item is tagged for. Defaults to the file's "exam", or the site's main exam. */
  tags: z.array(slug, { message: "tags must be a list of slugs" }).max(10).optional(),
  mcqs: z.array(caMcqSchema, { message: "mcqs must be a list" }).max(5, "at most 5 MCQs per item").optional().default([]),
});

export const currentAffairsFileSchema = z
  .object({
    /** Optional: the exam slug used as the default tag. */
    exam: slug.optional(),
    /** Default event date for every item, e.g. the day you are uploading for. */
    date: isoDate.optional(),
    /** Default source name for every item, e.g. "PIB". */
    source: text(120).optional(),
    news: z.array(caNewsItemSchema, { message: "news must be a list" }).min(1, "news is empty").max(300, "import at most 300 news items at a time"),
  })
  .superRefine((v, ctx) => {
    v.news.forEach((n, i) => {
      if (!n.event_date && !v.date) {
        ctx.addIssue({ code: "custom", path: ["news", i, "event_date"], message: 'event_date is required (or set "date" at the top of the file)' });
      }
      if ((n.source || v.source || "").length < 2) {
        ctx.addIssue({ code: "custom", path: ["news", i, "source"], message: 'source is required (or set "source" at the top of the file)' });
      }
    });
  });

export const IMPORT_SCHEMAS = {
  syllabus: syllabusFileSchema,
  questions: questionsFileSchema,
  pyq: pyqFileSchema,
  descriptive: descriptiveFileSchema,
  topics: topicsFileSchema,
  current_affairs: currentAffairsFileSchema,
} as const;

/** Keys each object may have; anything else is reported as a warning (usually a typo). */
export const KNOWN_KEYS: Record<ImportType, Record<string, string[]>> = {
  syllabus: {
    root: ["exam", "subjects"],
    subject: Object.keys(syllabusSubjectSchema.shape),
    topic: Object.keys(syllabusTopicSchema.shape),
    subtopic: Object.keys(syllabusSubtopicSchema.shape),
  },
  questions: {
    root: ["exam", "questions"],
    item: Object.keys(questionItemSchema.shape),
  },
  pyq: {
    root: ["exam", "paper", "questions"],
    paper: [...Object.keys(paperBase), "type", "marks_per_question", "negative_mark"],
    item: Object.keys(pyqItemSchema.shape),
  },
  descriptive: {
    root: ["exam", "paper", "questions"],
    paper: [...Object.keys(paperBase), "type"],
    item: Object.keys(descriptiveItemSchema.shape),
  },
  topics: { root: ["exam", "topics"], item: Object.keys(topicItemSchema.shape) },
  current_affairs: {
    root: ["exam", "date", "source", "news"],
    item: Object.keys(caNewsItemSchema.shape),
    mcq: Object.keys(caMcqSchema.shape),
  },
};

export type SyllabusFile = z.input<typeof syllabusFileSchema>;
export type QuestionsFile = z.input<typeof questionsFileSchema>;
export type PyqFile = z.input<typeof pyqFileSchema>;
export type DescriptiveFile = z.input<typeof descriptiveFileSchema>;
export type TopicsFile = z.input<typeof topicsFileSchema>;
export type CurrentAffairsFile = z.input<typeof currentAffairsFileSchema>;

// ── Templates (also the documentation of each format) ─────────────────────────
export const IMPORT_TEMPLATES: Record<ImportType, unknown> = {
  syllabus: {
    exam: "kerala-hc-assistant",
    subjects: [
      {
        slug: "general-knowledge",
        name: "General Knowledge",
        marks: 40,
        topics: [
          {
            slug: "indian-constitution-polity",
            title: "Indian Constitution & Polity",
            content_md: "## Making of the Constitution\n…",
            subtopics: [
              { slug: "fundamental-rights", title: "Fundamental Rights", content_md: "## Articles 12–35\n…" },
              { slug: "directive-principles", title: "Directive Principles", content_md: "## Articles 36–51\n…" },
            ],
          },
          { slug: "kerala-renaissance", title: "Kerala Renaissance", content_md: "## Sree Narayana Guru\n…" },
        ],
      },
    ],
  } satisfies SyllabusFile,
  questions: {
    exam: "kerala-hc-assistant",
    questions: [
      {
        subject: "general-english",
        topic: "synonyms-antonyms",
        question: 'Choose the synonym of "Abundant".',
        options: ["Scarce", "Plentiful", "Rare", "Little"],
        answer: "B",
        explanation: "Abundant means existing in large quantities.",
        difficulty: "easy",
        important: true,
        source: "manual",
      },
    ],
  } satisfies QuestionsFile,
  pyq: {
    exam: "kerala-hc-assistant",
    paper: {
      year: 2024,
      type: "objective",
      title: "HC Assistant Objective Test 2024",
      duration_minutes: 75,
      marks_per_question: 1,
      negative_mark: 0.25,
      access: "bundle",
      bundle: "pyq-pack",
      source_note: "Official question paper, High Court of Kerala",
    },
    questions: [
      {
        no: 1,
        subject: "general-english",
        topic: "idioms-phrases",
        question: "The idiom 'to break the ice' means:",
        options: ["To start a conversation", "To end a friendship", "To make a mistake", "To travel in winter"],
        answer: "A",
        explanation: "It means to relieve tension and start a conversation.",
        outdated: false,
      },
    ],
  } satisfies PyqFile,
  descriptive: {
    exam: "kerala-hc-assistant",
    paper: {
      year: 2024,
      type: "descriptive",
      title: "HC Assistant Descriptive Test 2024",
      duration_minutes: 60,
      access: "bundle",
      bundle: "pyq-pack",
    },
    questions: [
      {
        no: 1,
        writing_type: "precis",
        prompt: "Write a précis of the following passage in about one-third of its length.",
        passage: "…",
        word_limit: 120,
        marks: 10,
        suggested_minutes: 15,
        model_answer: "…",
        rubric: [
          { point: "Keeps all key ideas of the passage", marks: 4 },
          { point: "Within the word limit", marks: 2 },
          { point: "Own words, no copying of sentences", marks: 2 },
          { point: "Suitable title, correct grammar", marks: 2 },
        ],
      },
    ],
  } satisfies DescriptiveFile,
  topics: {
    exam: "kerala-hc-assistant",
    topics: [
      {
        subject: "general-knowledge",
        slug: "kerala-renaissance",
        title: "Kerala Renaissance",
        content_md: "## Sree Narayana Guru\n…\n## Chattampi Swamikal\n…",
        is_static_gk: true,
        order: 3,
      },
    ],
  } satisfies TopicsFile,
  current_affairs: {
    date: "2026-12-21",
    source: "PIB",
    news: [
      {
        title: "Example: Union Cabinet approves a new national scheme",
        summary:
          "Write 3–5 short lines in your own words: what happened, who was involved, where and when, and the figures worth remembering. Bold one or two key facts with **double asterisks**.",
        category: "national",
        source_url: "https://pib.gov.in/",
        mcqs: [
          {
            question: "Example: Which ministry launched the scheme?",
            options: ["Ministry A", "Ministry B", "Ministry C", "Ministry D"],
            answer: "B",
            explanation: "One sentence on why B is correct.",
          },
        ],
      },
      {
        title: "Example: Kerala government announces a new state programme",
        summary: "Items without MCQs are fine. This one overrides the file's date and source.",
        category: "kerala",
        event_date: "2026-12-20",
        source: "Kerala PRD",
        source_url: "https://prd.kerala.gov.in/",
      },
    ],
  } satisfies CurrentAffairsFile,
};

/** Works out the format from the JSON's shape, so the admin doesn't have to pick it. */
export function detectImportType(value: unknown): ImportType | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const v = value as Record<string, unknown>;
  if (Array.isArray(v.news)) return "current_affairs";
  if (Array.isArray(v.subjects)) return "syllabus";
  const paper = v.paper as Record<string, unknown> | undefined;
  const qs = Array.isArray(v.questions) ? (v.questions as Record<string, unknown>[]) : null;
  if (paper?.type === "descriptive" || qs?.some((q) => q && typeof q === "object" && "writing_type" in q)) return "descriptive";
  if (paper) return "pyq";
  if (Array.isArray(v.topics)) return "topics";
  if (qs) return "questions";
  return null;
}
