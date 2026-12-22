"use server";

import { and, eq, ne } from "drizzle-orm";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getDb, schema as s } from "@/db";
import {
  adminGuard,
  fail,
  formObject,
  invalid,
  isFkViolation,
  isUniqueViolation,
  ok,
  refreshContent,
  type ActionState,
} from "@/lib/admin/action";
import { normalizeQuestion, similarity } from "@/lib/import/text";
import { audit } from "@/lib/audit";
import { syncPaperTest } from "@/lib/pyq-sync";
import { buildImportPreview, insertImportRows, type ImportFormat, type ImportPreview } from "@/lib/admin/import";

const uuid = z.uuid();

// ── Question editor (v2) ─────────────────────────────────────────────
const editorSchema = z
  .object({
    id: uuid.nullish(),
    topicId: z.uuid({ message: "Choose a topic." }),
    questionText: z.string().trim().min(3, "Write the question.").max(5000),
    optionA: z.string().trim().min(1, "Required.").max(1000),
    optionB: z.string().trim().min(1, "Required.").max(1000),
    optionC: z.string().trim().min(1, "Required.").max(1000),
    optionD: z.string().trim().min(1, "Required.").max(1000),
    correctOption: z.enum(["a", "b", "c", "d"], { message: "Choose the correct option." }),
    explanationMd: z.string().trim().max(10000).default(""),
    difficulty: z.enum(["easy", "medium", "hard"]).nullable(),
    isImportant: z.boolean(),
    source: z.enum(["manual", "ai", "pyq"]),
    pyqPaperId: uuid.nullable(),
    pyqQuestionNo: z.number().int().min(1, "1 or more.").max(1000).nullable(),
    pyqYear: z.number().int().min(1950, "Check the year.").max(2100, "Check the year.").nullable(),
    isOutdated: z.boolean(),
    isVerified: z.boolean(),
    isPublished: z.boolean(),
  })
  .superRefine((v, ctx) => {
    const opts = [v.optionA, v.optionB, v.optionC, v.optionD].map((o) => o.toLowerCase());
    if (new Set(opts).size < 4) ctx.addIssue({ code: "custom", path: ["optionD"], message: "Two options are identical." });
    if (v.pyqPaperId && !v.pyqQuestionNo) ctx.addIssue({ code: "custom", path: ["pyqQuestionNo"], message: "Add the question number in the paper." });
  });
export type QuestionEditorInput = z.input<typeof editorSchema>;
export type SaveQuestionResult = ActionState & { id?: string };

export async function saveQuestionV2(input: QuestionEditorInput): Promise<SaveQuestionResult> {
  await adminGuard();
  const parsed = editorSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const { id, ...v } = parsed.data;
  const db = getDb();
  try {
    const savedId = await db.transaction(async (tx) => {
      let paperYear: number | null = null;
      if (v.pyqPaperId) {
        const [paper] = await tx
          .select({ year: s.pyqPapers.year, type: s.pyqPapers.paperType })
          .from(s.pyqPapers)
          .where(eq(s.pyqPapers.id, v.pyqPaperId));
        if (!paper || paper.type !== "objective") throw new FieldError("pyqPaperId", "Choose an objective paper.");
        paperYear = paper.year;
      }
      const values = {
        ...v,
        pyqQuestionNo: v.pyqPaperId ? v.pyqQuestionNo : null,
        // A question on a paper is a PYQ of that year; AI-prepared text stays marked as AI until rewritten.
        source: v.pyqPaperId ? ("pyq" as const) : v.pyqYear && v.source === "manual" ? ("pyq" as const) : v.source,
        pyqYear: paperYear ?? v.pyqYear,
      };
      let oldPaper: string | null = null;
      let rowId = id ?? null;
      if (id) {
        const [prev] = await tx.select({ paper: s.questions.pyqPaperId }).from(s.questions).where(eq(s.questions.id, id));
        if (!prev) throw new FieldError("form", "This question no longer exists.");
        oldPaper = prev.paper;
        await tx.update(s.questions).set(values).where(eq(s.questions.id, id));
      } else {
        const [row] = await tx.insert(s.questions).values(values).returning({ id: s.questions.id });
        rowId = row.id;
      }
      // Keep the paper's full test in step with its questions.
      for (const paperId of new Set([oldPaper, values.pyqPaperId].filter((x): x is string => Boolean(x)))) {
        await syncPaperTest(tx, paperId);
      }
      return rowId!;
    });
    await audit({
      action: id ? "admin.question.update" : "admin.question.create",
      target: { type: "question", id: savedId },
      summary: `${id ? "Updated" : "Added"} a question${v.isPublished ? "" : " (unpublished)"}`,
      meta: { topicId: v.topicId, pyqPaperId: v.pyqPaperId, isVerified: v.isVerified, isPublished: v.isPublished, question: v.questionText },
    });
    refreshContent("/admin/questions", "/pyq");
    return { ...ok(id ? "Question saved." : "Question added."), id: savedId };
  } catch (err) {
    if (err instanceof FieldError) return fail(err.message, { [err.field]: err.message });
    if (isUniqueViolation(err)) {
      return fail("That question number is already used in this paper.", { pyqQuestionNo: "Already used in this paper." });
    }
    throw err;
  }
}

class FieldError extends Error {
  constructor(
    public field: string,
    message: string,
  ) {
    super(message);
  }
}

export type SimilarQuestion = { id: string; text: string; topic: string; score: number; exact: boolean };

/** Possible duplicates of a question being typed: same subject, near-identical normalised text. */
export async function findSimilarQuestions(input: { topicId: string; text: string; excludeId?: string | null }): Promise<SimilarQuestion[]> {
  await adminGuard();
  const parsed = z
    .object({ topicId: uuid, text: z.string().max(5000), excludeId: uuid.nullish() })
    .safeParse(input);
  if (!parsed.success) return [];
  const want = normalizeQuestion(parsed.data.text);
  if (want.length < 12) return [];
  const db = getDb();
  const [topic] = await db.select({ subjectId: s.topics.subjectId }).from(s.topics).where(eq(s.topics.id, parsed.data.topicId));
  if (!topic) return [];
  const rows = await db
    .select({ id: s.questions.id, text: s.questions.questionText, topic: s.topics.title })
    .from(s.questions)
    .innerJoin(s.topics, eq(s.topics.id, s.questions.topicId))
    .where(
      and(
        eq(s.questions.subjectId, topic.subjectId),
        parsed.data.excludeId ? ne(s.questions.id, parsed.data.excludeId) : undefined,
      ),
    );
  return rows
    .map((r) => {
      const n = normalizeQuestion(r.text);
      const score = n === want ? 1 : Math.abs(n.length - want.length) > want.length * 0.5 ? 0 : similarity(n, want);
      return { id: r.id, text: r.text, topic: r.topic, score, exact: n === want };
    })
    .filter((r) => r.score >= 0.82)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);
}

export async function setQuestionFlag(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await adminGuard();
  const parsed = z
    .object({ id: uuid, field: z.enum(["isVerified", "isPublished"]), value: z.enum(["true", "false"]) })
    .safeParse(formObject(formData));
  if (!parsed.success) return fail("Invalid request.");
  const { id, field, value } = parsed.data;
  await getDb().update(s.questions).set({ [field]: value === "true" }).where(eq(s.questions.id, id));
  const label = field === "isVerified" ? (value === "true" ? "Verified" : "Unverified") : value === "true" ? "Published" : "Unpublished";
  await audit({ action: "admin.question.flag", target: { type: "question", id }, summary: `${label} a question`, meta: { field, value: value === "true" } });
  refreshContent("/admin/questions");
  return ok("");
}

export async function deleteQuestion(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await adminGuard();
  const id = uuid.safeParse(formData.get("id"));
  if (!id.success) return fail("Invalid request.");
  try {
    const [gone] = await getDb().delete(s.questions).where(eq(s.questions.id, id.data)).returning({ question: s.questions.questionText, topicId: s.questions.topicId });
    if (gone) await audit({ action: "admin.question.delete", target: { type: "question", id: id.data }, summary: "Deleted a question", meta: gone });
  } catch (err) {
    if (isFkViolation(err)) {
      return fail("This question is used in a test or past attempts. Unpublish it instead.");
    }
    throw err;
  }
  refreshContent("/admin/questions");
  redirect("/admin/questions");
}

// ── Bulk import ────────────────────────────────────────────────────
const importSchema = z.object({
  text: z.string().min(1, "Paste or upload some data.").max(3_000_000, "File is too large (max 3 MB)."),
  format: z.enum(["csv", "json"]),
});

export async function previewImport(input: { text: string; format: ImportFormat }): Promise<ImportPreview> {
  await adminGuard();
  const parsed = importSchema.safeParse(input);
  if (!parsed.success) {
    return { rows: [], total: 0, valid: 0, invalid: 0, duplicates: 0, fatal: parsed.error.issues[0]?.message };
  }
  return buildImportPreview(parsed.data.text, parsed.data.format);
}

export async function commitImport(input: {
  text: string;
  format: ImportFormat;
  verifyNonAi: boolean;
  publish: boolean;
}): Promise<{ ok: true; inserted: number; skipped: number } | { ok: false; error: string }> {
  await adminGuard();
  const parsed = importSchema
    .extend({ verifyNonAi: z.boolean(), publish: z.boolean() })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid import." };

  // Re-validate on the server: never trust the preview the browser holds.
  const preview = await buildImportPreview(parsed.data.text, parsed.data.format);
  if (preview.fatal) return { ok: false, error: preview.fatal };
  const inserted = await insertImportRows(preview.rows, {
    verifyNonAi: parsed.data.verifyNonAi,
    publish: parsed.data.publish,
  });
  await audit({
    action: "admin.import.questions",
    summary: `Imported ${inserted} questions from ${parsed.data.format.toUpperCase()} (${preview.total - inserted} skipped)`,
    meta: { format: parsed.data.format, inserted, skipped: preview.total - inserted, publish: parsed.data.publish, verifyNonAi: parsed.data.verifyNonAi },
  });
  refreshContent("/admin/questions");
  return { ok: true, inserted, skipped: preview.total - inserted };
}
