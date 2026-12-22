"use server";

import { and, count, eq, isNotNull } from "drizzle-orm";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getDb, schema as s } from "@/db";
import { type ActionState, adminGuard, fail, formObject, isUniqueViolation, ok, refreshContent, zodErrors } from "@/lib/admin/action";
import { audit, q } from "@/lib/audit";
import { syncPaperTest } from "@/lib/pyq-sync";

const uuid = z.uuid();

/** The writing type (a topic under a descriptive section), with its exam. */
async function writingType(topicId: string) {
  const [row] = await getDb()
    .select({ id: s.topics.id, slug: s.topics.slug, examId: s.subjects.examId, kind: s.subjects.kind })
    .from(s.topics)
    .innerJoin(s.subjects, eq(s.subjects.id, s.topics.subjectId))
    .where(eq(s.topics.id, topicId));
  return row?.kind === "descriptive" ? row : null;
}

function refreshDescriptive(...typeSlugs: (string | undefined)[]) {
  refreshContent("/admin/descriptive", "/descriptive", ...typeSlugs.filter(Boolean).map((t) => `/descriptive/${t}`));
}

// ── Guides ────────────────────────────────────────────────────────────────────
const guideSchema = z.object({
  id: uuid.nullish(),
  topicId: z.uuid({ message: "Choose a writing type." }),
  title: z.string().trim().min(3, "Give the guide a title.").max(200),
  contentMd: z.string().max(100_000, "The guide is too long.").default(""),
  sortOrder: z.number().int().min(0).max(1000).default(0),
  isPublished: z.boolean(),
});
export type GuideInput = z.input<typeof guideSchema>;
export type SaveResult = ActionState & { id?: string };

export async function saveGuide(input: GuideInput): Promise<SaveResult> {
  await adminGuard();
  const v = guideSchema.safeParse(input);
  if (!v.success) return fail("Please fix the highlighted fields.", zodErrors(v.error));
  const type = await writingType(v.data.topicId);
  if (!type) return fail("Choose a writing type.", { topicId: "Not a writing type." });
  const { id, ...values } = v.data;
  const db = getDb();
  let savedId = id ?? undefined;
  let oldSlug: string | undefined;
  if (id) {
    const [old] = await db
      .select({ slug: s.topics.slug })
      .from(s.writingGuides)
      .innerJoin(s.topics, eq(s.topics.id, s.writingGuides.topicId))
      .where(eq(s.writingGuides.id, id));
    if (!old) return fail("That guide no longer exists.");
    oldSlug = old.slug;
    await db.update(s.writingGuides).set(values).where(eq(s.writingGuides.id, id));
  } else {
    [{ id: savedId }] = await db.insert(s.writingGuides).values(values).returning({ id: s.writingGuides.id });
  }
  await audit({
    action: id ? "admin.guide.update" : "admin.guide.create",
    target: { type: "writing_guide", id: savedId },
    summary: `${id ? "Updated" : "Created"} writing guide ${q(values.title)}${values.isPublished ? "" : " (unpublished)"}`,
    meta: { writingType: type.slug, isPublished: values.isPublished },
  });
  refreshDescriptive(type.slug, oldSlug);
  return { ...ok(id ? "Guide saved." : "Guide created."), id: savedId };
}

export async function deleteGuide(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await adminGuard();
  const id = uuid.safeParse(formData.get("id"));
  if (!id.success) return fail("Invalid request.");
  const [row] = await getDb()
    .delete(s.writingGuides)
    .where(eq(s.writingGuides.id, id.data))
    .returning({ topicId: s.writingGuides.topicId, title: s.writingGuides.title });
  const type = row ? await writingType(row.topicId) : null;
  if (row) await audit({ action: "admin.guide.delete", target: { type: "writing_guide", id: id.data }, summary: `Deleted writing guide ${q(row.title)}`, meta: { writingType: type?.slug } });
  refreshDescriptive(type?.slug);
  redirect(`/admin/descriptive${type ? `?type=${type.slug}` : ""}`);
}

// ── Questions ─────────────────────────────────────────────────────────────────
const nullableInt = (min: number, max: number, msg: string) => z.number().int(msg).min(min, msg).max(max, msg).nullable();

const questionSchema = z
  .object({
    id: uuid.nullish(),
    topicId: z.uuid({ message: "Choose a writing type." }),
    pyqPaperId: uuid.nullable(),
    pyqQuestionNo: nullableInt(1, 100, "1–100."),
    promptMd: z.string().trim().min(5, "Write the question.").max(10_000),
    passageMd: z.string().trim().max(30_000).default(""),
    instructionsMd: z.string().trim().max(5000).default(""),
    wordLimit: nullableInt(1, 5000, "1–5000 words."),
    marks: z.number({ message: "Enter the marks." }).positive("More than 0.").max(200),
    suggestedMinutes: nullableInt(1, 300, "1–300 minutes."),
    modelAnswerMd: z.string().trim().max(30_000).default(""),
    rubric: z
      .array(
        z.object({
          point: z.string().trim().min(2, "Describe the point.").max(500),
          marks: z.number({ message: "Marks?" }).positive("More than 0.").max(200),
        }),
      )
      .max(30),
    isImportant: z.boolean(),
    isPublished: z.boolean(),
    sortOrder: z.number().int().min(0).max(10_000).default(0),
  })
  .superRefine((v, ctx) => {
    if (v.pyqPaperId && !v.pyqQuestionNo) ctx.addIssue({ code: "custom", path: ["pyqQuestionNo"], message: "Add the question number in the paper." });
    if (v.isPublished && !v.modelAnswerMd) ctx.addIssue({ code: "custom", path: ["modelAnswerMd"], message: "Add a model answer before publishing." });
  });
export type DescriptiveQuestionInput = z.input<typeof questionSchema>;

class FieldError extends Error {
  constructor(
    public field: string,
    message: string,
  ) {
    super(message);
  }
}

export async function saveDescriptiveQuestion(input: DescriptiveQuestionInput): Promise<SaveResult> {
  await adminGuard();
  const v = questionSchema.safeParse(input);
  if (!v.success) return fail("Please fix the highlighted fields.", zodErrors(v.error));
  const type = await writingType(v.data.topicId);
  if (!type) return fail("Choose a writing type.", { topicId: "Not a writing type." });
  const { id, pyqPaperId, pyqQuestionNo, ...values } = v.data;
  const db = getDb();

  try {
    const result = await db.transaction(async (tx) => {
      let oldPaperId: string | null = null;
      let oldSlug: string | undefined;
      if (id) {
        const [old] = await tx
          .select({ paperId: s.descriptiveQuestions.pyqPaperId, slug: s.topics.slug })
          .from(s.descriptiveQuestions)
          .innerJoin(s.topics, eq(s.topics.id, s.descriptiveQuestions.topicId))
          .where(eq(s.descriptiveQuestions.id, id));
        if (!old) throw new FieldError("form", "That question no longer exists.");
        oldPaperId = old.paperId;
        oldSlug = old.slug;
      }
      if (pyqPaperId) {
        const [paper] = await tx
          .select({ type: s.pyqPapers.paperType, examId: s.pyqPapers.examId })
          .from(s.pyqPapers)
          .where(eq(s.pyqPapers.id, pyqPaperId));
        if (!paper || paper.type !== "descriptive") throw new FieldError("pyqPaperId", "Choose a descriptive paper.");
        if (paper.examId !== type.examId) throw new FieldError("pyqPaperId", "That paper is for another exam.");
      }
      const row = {
        ...values,
        examId: type.examId,
        pyqPaperId,
        pyqQuestionNo: pyqPaperId ? pyqQuestionNo : null,
      };
      let savedId = id ?? undefined;
      if (id) await tx.update(s.descriptiveQuestions).set(row).where(eq(s.descriptiveQuestions.id, id));
      else [{ id: savedId }] = await tx.insert(s.descriptiveQuestions).values(row).returning({ id: s.descriptiveQuestions.id });

      for (const p of new Set([oldPaperId, pyqPaperId].filter(Boolean) as string[])) await syncPaperTest(tx, p);
      return { savedId, oldSlug, papers: [oldPaperId, pyqPaperId].filter(Boolean) as string[] };
    });
    await audit({
      action: id ? "admin.descriptive_question.update" : "admin.descriptive_question.create",
      target: { type: "descriptive_question", id: result.savedId },
      summary: `${id ? "Updated" : "Added"} a ${type.slug} question${values.isPublished ? "" : " (unpublished)"}`,
      meta: { writingType: type.slug, pyqPaperId, pyqQuestionNo, marks: values.marks, prompt: values.promptMd },
    });
    refreshDescriptive(type.slug, result.oldSlug);
    refreshContent("/pyq", ...result.papers.flatMap((p) => [`/pyq/${p}`, `/admin/pyq/${p}`]));
    return { ...ok(id ? "Question saved." : "Question added."), id: result.savedId };
  } catch (err) {
    if (err instanceof FieldError) return fail(err.message, { [err.field]: err.message });
    if (isUniqueViolation(err)) return fail("That question number is already used in this paper.", { pyqQuestionNo: "Already used in this paper." });
    throw err;
  }
}

export async function deleteDescriptiveQuestion(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await adminGuard();
  const parsed = z.object({ id: uuid }).safeParse(formObject(formData));
  if (!parsed.success) return fail("Invalid request.");
  const db = getDb();
  const [{ n }] = await db
    .select({ n: count() })
    .from(s.descriptiveAttempts)
    .where(and(eq(s.descriptiveAttempts.descriptiveQuestionId, parsed.data.id), isNotNull(s.descriptiveAttempts.submittedAt)));
  if (Number(n) > 0) {
    return fail(`Students have submitted ${n} answer${Number(n) === 1 ? "" : "s"} to this question. Unpublish it instead, so their answers are kept.`);
  }
  const typeSlug = await db.transaction(async (tx) => {
    const [row] = await tx
      .delete(s.descriptiveQuestions)
      .where(eq(s.descriptiveQuestions.id, parsed.data.id))
      .returning({ paperId: s.descriptiveQuestions.pyqPaperId, topicId: s.descriptiveQuestions.topicId });
    if (row?.paperId) await syncPaperTest(tx, row.paperId);
    const [t] = row ? await tx.select({ slug: s.topics.slug }).from(s.topics).where(eq(s.topics.id, row.topicId)) : [];
    return t?.slug;
  });
  await audit({ action: "admin.descriptive_question.delete", target: { type: "descriptive_question", id: parsed.data.id }, summary: `Deleted a ${typeSlug ?? "writing"} question` });
  refreshDescriptive(typeSlug);
  refreshContent("/pyq");
  redirect(`/admin/descriptive${typeSlug ? `?type=${typeSlug}` : ""}`);
}
