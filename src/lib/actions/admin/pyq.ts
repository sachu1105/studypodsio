"use server";

import { and, count, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getDb, schema as s } from "@/db";
import {
  adminGuard,
  fail,
  formObject,
  invalid,
  isUniqueViolation,
  ok,
  refreshContent,
  zCheckbox,
  type ActionState,
} from "@/lib/admin/action";
import { audit, q } from "@/lib/audit";
import { syncPaperTest } from "@/lib/pyq-sync";

const uuid = z.uuid();
const optNum = (min: number, max: number) =>
  z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? Number(v) : null))
    .pipe(z.number({ message: "Enter a number." }).min(min).max(max).nullable());

const paperSchema = z
  .object({
    id: uuid.optional().or(z.literal("").transform(() => undefined)),
    examId: uuid,
    year: z.coerce.number({ message: "Enter the year." }).int().min(1950, "Check the year.").max(2100, "Check the year."),
    paperType: z.enum(["objective", "descriptive"]),
    title: z.string().trim().min(3, "Required.").max(300),
    examDate: z
      .string()
      .trim()
      .optional()
      .transform((v) => v || null)
      .pipe(z.iso.date({ message: "Use a date like 2024-03-17." }).nullable()),
    durationMinutes: z.coerce.number({ message: "Enter minutes." }).int().min(1).max(600),
    totalMarks: optNum(0.5, 10000),
    marksPerQuestion: z.coerce.number({ message: "Enter a number." }).positive("More than 0.").max(100).default(1),
    negativeMark: z.coerce.number({ message: "Enter a number." }).min(0).max(100).default(0),
    bundleId: uuid.optional().or(z.literal("").transform(() => undefined)),
    sourceNote: z.string().trim().max(500).default(""),
    isPublished: zCheckbox,
  });

export async function savePaper(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await adminGuard();
  const parsed = paperSchema.safeParse(formObject(formData));
  if (!parsed.success) return invalid(parsed.error);
  const { id, bundleId, ...v } = parsed.data;
  // The bundle decides: its papers are paid while it is on sale, and free otherwise.
  const [bundle] = bundleId
    ? await getDb().select({ onSale: s.bundles.isActive }).from(s.bundles).where(eq(s.bundles.id, bundleId))
    : [];
  if (bundleId && !bundle) return fail("That bundle no longer exists.", { bundleId: "Choose another." });
  const values = { ...v, bundleId: bundleId ?? null, access: bundle?.onSale ? ("bundle" as const) : ("free" as const) };
  let paperId = id;
  try {
    await getDb().transaction(async (tx) => {
      if (id) {
        const [prev] = await tx.select({ type: s.pyqPapers.paperType }).from(s.pyqPapers).where(eq(s.pyqPapers.id, id));
        if (prev && prev.type !== values.paperType) {
          const [{ n }] =
            prev.type === "objective"
              ? await tx.select({ n: count() }).from(s.questions).where(eq(s.questions.pyqPaperId, id))
              : await tx.select({ n: count() }).from(s.descriptiveQuestions).where(eq(s.descriptiveQuestions.pyqPaperId, id));
          if (Number(n) > 0) throw new TypeChange();
        }
        await tx.update(s.pyqPapers).set(values).where(eq(s.pyqPapers.id, id));
      } else {
        const [row] = await tx.insert(s.pyqPapers).values(values).returning({ id: s.pyqPapers.id });
        paperId = row.id;
      }
      await syncPaperTest(tx, paperId!);
    });
  } catch (err) {
    if (err instanceof TypeChange) return fail("This paper has questions; its type can't change.", { paperType: "Has questions." });
    if (isUniqueViolation(err)) return fail(`There is already a ${values.paperType} paper for ${values.year}.`, { year: "Already exists." });
    throw err;
  }
  await audit({
    action: id ? "admin.pyq_paper.update" : "admin.pyq_paper.create",
    target: { type: "pyq_paper", id: paperId },
    summary: `${id ? "Updated" : "Created"} ${values.year} ${values.paperType} paper ${q(values.title)}${values.isPublished ? "" : " (unpublished)"}`,
    meta: { year: values.year, paperType: values.paperType, access: values.access, bundleId: values.bundleId, isPublished: values.isPublished },
  });
  refreshContent("/admin/pyq", "/admin/bundles", "/pyq", "/pyq/analysis", "/bundles");
  if (!id) redirect(`/admin/pyq/${paperId}`);
  return ok("Paper saved.");
}

class TypeChange extends Error {}

export async function resyncPaper(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await adminGuard();
  const id = uuid.safeParse(formData.get("id"));
  if (!id.success) return fail("Invalid request.");
  const res = await getDb().transaction((tx) => syncPaperTest(tx, id.data));
  if (!res) return fail("Paper not found.");
  await audit({ action: "admin.pyq_paper.resync", target: { type: "pyq_paper", id: id.data }, summary: `Re-synced a paper's full test (${res.questionCount} questions)`, meta: res });
  refreshContent("/admin/pyq", "/pyq");
  return ok(`Full test has ${res.questionCount} questions${res.frozen ? " (attempted, so only additions were made)" : ""}.`);
}

export async function deletePaper(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await adminGuard();
  const id = uuid.safeParse(formData.get("id"));
  if (!id.success) return fail("Invalid request.");
  const db = getDb();
  const [test] = await db.select({ id: s.tests.id }).from(s.tests).where(eq(s.tests.pyqPaperId, id.data));
  if (test) {
    const [{ n }] = await db.select({ n: count() }).from(s.attempts).where(eq(s.attempts.testId, test.id));
    if (Number(n) > 0) return fail("Students have attempted this paper. Unpublish it instead.");
  }
  const gone = await db.transaction(async (tx) => {
    if (test) await tx.delete(s.tests).where(and(eq(s.tests.id, test.id)));
    // Questions stay in the bank (their paper link is cleared by the foreign key).
    const [row] = await tx
      .delete(s.pyqPapers)
      .where(eq(s.pyqPapers.id, id.data))
      .returning({ title: s.pyqPapers.title, year: s.pyqPapers.year, paperType: s.pyqPapers.paperType });
    return row;
  });
  if (gone) await audit({ action: "admin.pyq_paper.delete", target: { type: "pyq_paper", id: id.data }, summary: `Deleted ${gone.year} ${gone.paperType} paper ${q(gone.title)}`, meta: gone });
  refreshContent("/admin/pyq", "/pyq", "/pyq/analysis");
  redirect("/admin/pyq");
}
