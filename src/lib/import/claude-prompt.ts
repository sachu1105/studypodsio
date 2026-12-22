import type { ExportChoices } from "@/lib/import/export";
import { CA_CATEGORIES } from "@/lib/ca/constants";
import { IMPORT_TEMPLATES, IMPORT_TYPE_LABELS, type ImportType } from "@/lib/import/schemas";

/*
 * "Copy prompt for Claude": a ready-to-paste prompt that makes a chat assistant answer with JSON
 * this site imports first time. It carries the format, the rules and the live syllabus slugs.
 */

type Exam = ExportChoices["exams"][number];

const QUESTION_RULES = [
  'Each question: "question", "options" (exactly 4 strings, in order A, B, C, D), "answer" ("A", "B", "C" or "D") and a short "explanation" (1–3 sentences saying why the answer is right).',
  'Optional per question: "difficulty" ("easy", "medium" or "hard") and "important": true for must-know questions.',
  "All four options must be different. Only one option is correct.",
  "Keep Malayalam text in Malayalam when the material is in Malayalam.",
];

const RULES: Record<ImportType, string[]> = {
  syllabus: [
    'List subjects in "subjects". Each subject: "slug", "name", optional "marks" (its marks in the exam) and "topics".',
    'Each topic: "slug", "title", and "content_md" with study notes in Markdown (## headings, short paragraphs, bullet lists, tables where useful).',
    'A topic can have "subtopics" (one level only), with the same fields as a topic. Leave "subtopics" out when a topic has none.',
    "Use the existing slugs listed below for subjects and topics that already exist; those are updated. New slugs are created.",
  ],
  questions: [
    'Each question needs a "topic" slug from the list below (subtopic slugs work too).',
    ...QUESTION_RULES,
  ],
  pyq: [
    '"paper": "year", "type": "objective", "title", "duration_minutes", "marks_per_question", "negative_mark".',
    'Number questions with "no" exactly as in the paper.',
    'Give every question the "topic" slug from the list below that fits best.',
    ...QUESTION_RULES,
    'If an answer may have changed since the exam (current affairs), add "outdated": true.',
  ],
  descriptive: [
    'Each question: "writing_type" (a slug from the descriptive section below), "prompt", "marks", optional "word_limit", "passage" (for précis or comprehension), "model_answer" and a "rubric".',
    'Rubric: a list of { "point", "marks" } whose marks add up to the question\'s "marks".',
    'Include "paper" only for a real previous descriptive paper; then number questions with "no". Leave it out for practice questions.',
  ],
  topics: [
    'Each item: "subject" slug, "slug", "title" and "content_md" (study notes in Markdown).',
    'To place a topic under another topic as a subtopic, add "parent" with that topic\'s slug.',
  ],
  current_affairs: [
    "My material is news for an exam's General Knowledge paper. Keep only items an aspirant should remember: schemes, laws, appointments, awards, sports results, summits and agreements, defence, space and science, economy and RBI, environment, reports and rankings, important days, and anything significant about Kerala. Leave out routine meetings, visits, speeches and notices.",
    'Each item in "news": "title" (a short factual headline, at most 90 characters), "summary" and "category".',
    '"summary": 3 to 5 short sentences, at most 80 words, ENTIRELY in your own words. Never copy sentences or distinctive phrases from the material. Cover what happened, who, where, when and the figures worth remembering. You may bold one or two key facts with **double asterisks**.',
    `"category": one of ${CA_CATEGORIES.map((c) => `"${c}"`).join(", ")}.`,
    'Put the day the news is for in "date" at the top. Give an item its own "event_date" (YYYY-MM-DD) only when it differs.',
    'Put the main source in "source" at the top (e.g. "PIB"); give an item its own "source" only when it differs. Add "source_url" when my material has the link; never invent a link.',
    'Optional "mcqs" per item (0 to 2), only on facts stated in the material: "question", "options" (exactly 4, all of the same kind), "answer" ("A"–"D") and a one-sentence "explanation". No "all of the above" or "none of the above".',
  ],
};

function syllabusOutline(exam: Exam, type: ImportType) {
  const subjects = exam.subjects.filter((s) => (type === "descriptive" ? s.kind === "descriptive" : type === "syllabus" || type === "topics" || s.kind === "objective"));
  if (!subjects.length) return "(nothing yet)";
  return subjects
    .map((s) => {
      const top = s.topics.filter((t) => !t.parent);
      const lines = top.map((t) => {
        const subs = s.topics.filter((x) => x.parent === t.slug).map((x) => x.slug);
        return `    - ${t.slug}${subs.length ? `  (subtopics: ${subs.join(", ")})` : ""}`;
      });
      return [`  - subject ${s.slug} (${s.name})${s.kind === "descriptive" ? " [descriptive section: its topics are writing types]" : ""}`, ...lines].join("\n");
    })
    .join("\n");
}

export function buildClaudePrompt(type: ImportType, exam: Exam | undefined) {
  const label = IMPORT_TYPE_LABELS[type].label;
  const template = { ...(IMPORT_TEMPLATES[type] as Record<string, unknown>), ...(exam ? { exam: exam.slug } : {}) };
  return [
    `I run an exam-prep website. Convert the material I give you at the end into JSON for its "${label}" import.`,
    "",
    "Rules:",
    "- Answer with ONE ```json code block and nothing else. It must be valid JSON (double quotes, no comments, no trailing commas).",
    "- Use exactly the field names shown in the example. Don't add other fields.",
    '- Slugs are lowercase words joined by hyphens, e.g. "indian-constitution-polity".',
    ...RULES[type].map((r) => `- ${r}`),
    "- Be accurate. If something in my material is unclear or likely wrong, still include it but say so in the explanation.",
    "",
    exam ? `Exam slug: ${exam.slug} (${exam.name})` : "",
    ...(type === "current_affairs"
      ? []
      : ["Current syllabus slugs (use these; only invent a new slug when nothing fits):", exam ? syllabusOutline(exam, type) : "(none)"]),
    "",
    "Example of the format:",
    "```json",
    JSON.stringify(template, null, 2),
    "```",
    "",
    "My material:",
    "",
  ].join("\n");
}
