import "server-only";

import { inArray } from "drizzle-orm";
import Papa from "papaparse";
import { z } from "zod";
import { getDb, schema as s } from "@/db";

export type ImportFormat = "csv" | "json";

export type ImportRow = {
  line: number;
  topicSlug: string;
  question: string;
  options: [string, string, string, string];
  correct: string;
  source: string;
  pyqYear: number | null;
  explanation: string;
  topicId?: string;
  errors: string[];
  warnings: string[];
  duplicate: boolean;
};

export type ImportPreview = {
  rows: ImportRow[];
  total: number;
  valid: number;
  invalid: number;
  duplicates: number;
  fatal?: string;
};

const MAX_ROWS = 2000;

const ALIASES: Record<string, string> = {
  topic: "topic_slug",
  topicslug: "topic_slug",
  question_text: "question",
  q: "question",
  option_a: "a",
  option_b: "b",
  option_c: "c",
  option_d: "d",
  answer: "correct",
  correct_option: "correct",
  explanation_md: "explanation",
  year: "pyq_year",
};

function normKey(k: string) {
  const key = k.trim().toLowerCase().replace(/\s+/g, "_");
  return ALIASES[key] ?? ALIASES[key.replace(/_/g, "")] ?? key;
}

function normCorrect(v: string): string {
  const t = v.trim().toLowerCase().replace(/^option\s*/, "");
  const map: Record<string, string> = { "1": "a", "2": "b", "3": "c", "4": "d" };
  return map[t] ?? t;
}

const str = (v: unknown) => (v === null || v === undefined ? "" : String(v)).trim();

function parseRaw(text: string, format: ImportFormat): { records: Record<string, unknown>[]; fatal?: string } {
  if (format === "json") {
    try {
      const data = JSON.parse(text);
      const arr = Array.isArray(data) ? data : Array.isArray(data?.questions) ? data.questions : null;
      if (!arr) return { records: [], fatal: "JSON must be an array of question objects (or { \"questions\": [...] })." };
      return { records: arr.map((r: unknown) => (r && typeof r === "object" ? (r as Record<string, unknown>) : {})) };
    } catch (e) {
      return { records: [], fatal: `Invalid JSON: ${(e as Error).message}` };
    }
  }
  const res = Papa.parse<Record<string, string>>(text.replace(/^﻿/, ""), {
    header: true,
    skipEmptyLines: "greedy",
  });
  if (res.errors.length && !res.data.length) return { records: [], fatal: `Couldn't read CSV: ${res.errors[0].message}` };
  return { records: res.data };
}

const rowSchema = z.object({
  topicSlug: z.string().min(1, "topic_slug is required"),
  question: z.string().min(3, "question is required").max(5000, "question is too long"),
  a: z.string().min(1, "option a is required").max(1000),
  b: z.string().min(1, "option b is required").max(1000),
  c: z.string().min(1, "option c is required").max(1000),
  d: z.string().min(1, "option d is required").max(1000),
  correct: z.enum(["a", "b", "c", "d"], { message: "correct must be a, b, c or d" }),
  source: z.enum(["manual", "ai", "pyq"], { message: "source must be manual, ai or pyq" }),
  pyqYear: z.number().int().min(1950, "pyq_year looks wrong").max(2100, "pyq_year looks wrong").nullable(),
  explanation: z.string().max(10000),
});

/** Parses and validates an import without writing anything. */
export async function buildImportPreview(text: string, format: ImportFormat): Promise<ImportPreview> {
  const { records, fatal } = parseRaw(text, format);
  if (fatal) return { rows: [], total: 0, valid: 0, invalid: 0, duplicates: 0, fatal };
  if (records.length === 0) return { rows: [], total: 0, valid: 0, invalid: 0, duplicates: 0, fatal: "No rows found." };
  if (records.length > MAX_ROWS) {
    return { rows: [], total: records.length, valid: 0, invalid: 0, duplicates: 0, fatal: `Import at most ${MAX_ROWS} rows at a time.` };
  }

  const rows: ImportRow[] = records.map((rec, i) => {
    const r: Record<string, string> = {};
    for (const [k, v] of Object.entries(rec)) r[normKey(k)] = str(v);
    const yearRaw = r.pyq_year;
    const pyqYear = yearRaw ? Number(yearRaw) : null;
    const row: ImportRow = {
      line: format === "csv" ? i + 2 : i + 1, // CSV line numbers include the header row
      topicSlug: r.topic_slug?.toLowerCase() ?? "",
      question: r.question ?? "",
      options: [r.a ?? "", r.b ?? "", r.c ?? "", r.d ?? ""],
      correct: normCorrect(r.correct ?? ""),
      source: (r.source || "manual").toLowerCase(),
      pyqYear: pyqYear !== null && Number.isFinite(pyqYear) ? pyqYear : yearRaw ? NaN : null,
      explanation: r.explanation ?? "",
      errors: [],
      warnings: [],
      duplicate: false,
    };
    const check = rowSchema.safeParse({
      topicSlug: row.topicSlug,
      question: row.question,
      a: row.options[0],
      b: row.options[1],
      c: row.options[2],
      d: row.options[3],
      correct: row.correct,
      source: row.source,
      pyqYear: Number.isNaN(row.pyqYear) ? -1 : row.pyqYear,
      explanation: row.explanation,
    });
    if (!check.success) row.errors.push(...new Set(check.error.issues.map((iss) => iss.message)));
    if (row.source === "pyq" && !row.pyqYear) row.warnings.push("PYQ without pyq_year");
    if (new Set(row.options.map((o) => o.toLowerCase())).size < 4 && row.options.every(Boolean)) {
      row.warnings.push("Two options are identical");
    }
    return row;
  });

  // Resolve topic slugs.
  const db = getDb();
  const slugs = [...new Set(rows.map((r) => r.topicSlug).filter(Boolean))];
  const topics = slugs.length
    ? await db.select({ id: s.topics.id, slug: s.topics.slug }).from(s.topics).where(inArray(s.topics.slug, slugs))
    : [];
  const topicBySlug = new Map(topics.map((t) => [t.slug, t.id]));
  for (const r of rows) {
    if (!r.topicSlug) continue;
    const id = topicBySlug.get(r.topicSlug);
    if (id) r.topicId = id;
    else r.errors.push(`Unknown topic_slug "${r.topicSlug}"`);
  }

  // Duplicates: within the file, and against existing questions in the same topic.
  const key = (topicId: string, q: string) => `${topicId}::${q.trim().toLowerCase().replace(/\s+/g, " ")}`;
  const topicIds = [...new Set(rows.map((r) => r.topicId).filter((x): x is string => Boolean(x)))];
  const existing = topicIds.length
    ? await db
        .select({ topicId: s.questions.topicId, text: s.questions.questionText })
        .from(s.questions)
        .where(inArray(s.questions.topicId, topicIds))
    : [];
  const seen = new Set(existing.map((e) => key(e.topicId, e.text)));
  for (const r of rows) {
    if (!r.topicId || r.errors.length) continue;
    const k = key(r.topicId, r.question);
    if (seen.has(k)) {
      r.duplicate = true;
      r.warnings.push("Duplicate: already exists (will be skipped)");
    } else {
      seen.add(k);
    }
  }

  const invalid = rows.filter((r) => r.errors.length).length;
  const duplicates = rows.filter((r) => r.duplicate).length;
  return { rows, total: rows.length, valid: rows.length - invalid - duplicates, invalid, duplicates };
}

export async function insertImportRows(
  rows: ImportRow[],
  opts: { verifyNonAi: boolean; publish: boolean },
): Promise<number> {
  const toInsert = rows
    .filter((r) => !r.errors.length && !r.duplicate && r.topicId)
    .map((r) => ({
      topicId: r.topicId!,
      questionText: r.question,
      optionA: r.options[0],
      optionB: r.options[1],
      optionC: r.options[2],
      optionD: r.options[3],
      correctOption: r.correct as "a" | "b" | "c" | "d",
      explanationMd: r.explanation,
      source: r.source as "manual" | "ai" | "pyq",
      pyqYear: r.pyqYear,
      // AI-generated questions always need a human check before they go live.
      isVerified: r.source === "ai" ? false : opts.verifyNonAi,
      isPublished: opts.publish,
    }));
  if (!toInsert.length) return 0;
  const db = getDb();
  await db.transaction(async (tx) => {
    for (let i = 0; i < toInsert.length; i += 500) {
      await tx.insert(s.questions).values(toInsert.slice(i, i + 500));
    }
  });
  return toInsert.length;
}

export const IMPORT_TEMPLATE_CSV = `topic_slug,question,a,b,c,d,correct,explanation,source,pyq_year
indian-constitution-basics,"Article 21 guarantees:",Equality before law,Protection of life and personal liberty,Freedom of religion,Right to property,b,"**Article 21**: no person shall be deprived of life or personal liberty except by procedure established by law.",manual,
kerala-geography-renaissance,"How many districts does Kerala have?\nകേരളത്തിലെ ജില്ലകളുടെ എണ്ണം?",12,13,14,15,c,"Kerala has **14** districts.",manual,
`;

