import { parseAnswer } from "@/lib/import/text";

/*
 * Paste-to-parse (no AI). Turns plain text like this into editable questions:
 *
 *   Q1. Choose the synonym of "Abundant".
 *   A) Scarce
 *   B) Plentiful
 *   C) Rare
 *   D) Little
 *   Ans: B
 *   Exp: Abundant means existing in large quantities.
 *   Topic: Synonyms & Antonyms
 *
 * Blocks are separated by a blank line (or start at the next "Q<number>."). Exp: and Topic: are optional.
 * Questions and explanations may span several lines; Malayalam works.
 */

export type ParsedQuestion = {
  /** 1-based position of the block in the pasted text. */
  index: number;
  /** First line of the block in the pasted text (1-based). */
  line: number;
  question: string;
  options: [string, string, string, string];
  answer: "a" | "b" | "c" | "d" | "";
  explanation: string;
  /** As typed after "Topic:" (title or slug); empty means "use the default topic". */
  topic: string;
  errors: string[];
};

const Q_START = /^\s*(?:Q(?:uestion)?\s*\.?\s*\d+|\d+)\s*[.):-]\s*/i;
const OPTION = /^\s*\(?([A-Da-d])\s*[).:-]\s*(.*)$/;
const ANSWER = /^\s*(?:Ans(?:wer)?|Correct(?:\s*answer)?|Key)\s*[:.-]\s*(.*)$/i;
const EXPLANATION = /^\s*(?:Exp(?:lanation)?|Explain|Reason)\s*[:.-]\s*(.*)$/i;
const TOPIC = /^\s*Topic\s*[:.-]\s*(.*)$/i;

function splitBlocks(text: string): { start: number; lines: string[] }[] {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const hasNumbered = lines.some((l) => Q_START.test(l) && !OPTION.test(l));
  const blocks: { start: number; lines: string[] }[] = [];
  let current: { start: number; lines: string[] } | null = null;
  lines.forEach((raw, i) => {
    const line = raw.replace(/\s+$/, "");
    const blank = !line.trim();
    // With numbered questions, a new "Q12." starts a block even without a blank line before it,
    // and blank lines inside a block (e.g. in a long explanation) are allowed.
    const startsNew = hasNumbered ? Q_START.test(line) && !OPTION.test(line) : !blank && !current;
    if (startsNew) {
      if (current) blocks.push(current);
      current = { start: i + 1, lines: [line] };
      return;
    }
    if (blank) {
      if (!hasNumbered && current) {
        blocks.push(current);
        current = null;
      }
      return;
    }
    if (!current) current = { start: i + 1, lines: [] };
    current.lines.push(line);
  });
  if (current) blocks.push(current);
  return blocks.filter((b) => b.lines.some((l) => l.trim()));
}

export function parsePastedQuestions(text: string): ParsedQuestion[] {
  return splitBlocks(text).map((block, n) => {
    const q: ParsedQuestion = {
      index: n + 1,
      line: block.start,
      question: "",
      options: ["", "", "", ""],
      answer: "",
      explanation: "",
      topic: "",
      errors: [],
    };
    let field: "question" | "a" | "b" | "c" | "d" | "explanation" | "none" = "question";
    const append = (s: string) => {
      if (field === "question") q.question = q.question ? `${q.question}\n${s}` : s;
      else if (field === "explanation") q.explanation = q.explanation ? `${q.explanation}\n${s}` : s;
      else if (field !== "none") {
        const idx = "abcd".indexOf(field);
        q.options[idx] = q.options[idx] ? `${q.options[idx]} ${s}` : s;
      }
    };

    for (const [i, raw] of block.lines.entries()) {
      let m: RegExpExecArray | null;
      if (i === 0 && Q_START.test(raw) && !OPTION.test(raw)) {
        append(raw.replace(Q_START, "").trim());
      } else if ((m = ANSWER.exec(raw))) {
        const a = parseAnswer(m[1].trim().split(/\s+/)[0]);
        if (a) q.answer = a;
        else q.errors.push(`Answer "${m[1].trim()}" isn't A, B, C or D`);
        field = "none";
      } else if ((m = EXPLANATION.exec(raw))) {
        field = "explanation";
        if (m[1].trim()) append(m[1].trim());
      } else if ((m = TOPIC.exec(raw))) {
        q.topic = m[1].trim();
        field = "none";
      } else if ((m = OPTION.exec(raw)) && (field === "question" || "abcd".includes(field) || field === "none")) {
        const key = m[1].toLowerCase() as "a" | "b" | "c" | "d";
        field = key;
        q.options["abcd".indexOf(key)] = m[2].trim();
      } else {
        append(raw.trim());
      }
    }

    if (!q.question.trim()) q.errors.push("No question text");
    const missing = q.options.map((o, i) => (o.trim() ? null : "ABCD"[i])).filter(Boolean);
    if (missing.length) q.errors.push(`Missing option ${missing.join(", ")}`);
    if (!q.answer && !q.errors.some((e) => e.startsWith("Answer"))) q.errors.push("No answer (add a line like “Ans: B”)");
    return q;
  });
}

/** Match "Synonyms & Antonyms", "synonyms and antonyms" or "synonyms-antonyms" to a topic. */
export function matchTopic<T extends { title: string; slug: string }>(typed: string, topics: T[]): T | null {
  const norm = (s: string) =>
    s
      .toLowerCase()
      .replace(/&/g, " and ")
      .replace(/[^a-z0-9ഀ-ൿ]+/g, " ")
      .trim();
  const t = norm(typed);
  if (!t) return null;
  return (
    topics.find((x) => x.slug === typed.trim().toLowerCase()) ??
    topics.find((x) => norm(x.title) === t || norm(x.slug) === t) ??
    null
  );
}
