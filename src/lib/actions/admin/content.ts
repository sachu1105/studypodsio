"use server";

import { and, eq, isNull, max } from "drizzle-orm";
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
  zCheckbox,
  zInt,
  zSlug,
  type ActionState,
} from "@/lib/admin/action";
import { audit, q } from "@/lib/audit";
import { createAdminClient, TOPIC_FILES_BUCKET } from "@/lib/supabase/admin";
import { RESERVED_TYPE_SLUGS } from "@/lib/descriptive";
import { topicLinksSchema } from "@/lib/topic-links";
import { slugify } from "@/lib/utils";

const uuid = z.uuid();

// ── Exams ──────────────────────────────────────────────────────────
const examSchema = z.object({
  id: uuid.optional().or(z.literal("").transform(() => undefined)),
  name: z.string().trim().min(2, "Required.").max(120),
  slug: zSlug,
  description: z.string().trim().max(2000).default(""),
  isActive: zCheckbox,
});

export async function saveExam(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await adminGuard();
  const parsed = examSchema.safeParse(formObject(formData));
  if (!parsed.success) return invalid(parsed.error);
  const { id, ...values } = parsed.data;
  let newId: string | undefined;
  try {
    if (id) {
      await getDb().update(s.exams).set(values).where(eq(s.exams.id, id));
    } else {
      [{ id: newId }] = await getDb().insert(s.exams).values(values).returning({ id: s.exams.id });
    }
  } catch (err) {
    if (isUniqueViolation(err)) return fail("That slug is already used.", { slug: "Already in use." });
    throw err;
  }
  await audit({
    action: id ? "admin.exam.update" : "admin.exam.create",
    target: { type: "exam", id: id ?? newId },
    summary: `${id ? "Updated" : "Created"} exam ${q(values.name)}`,
    meta: { slug: values.slug, isActive: values.isActive },
  });
  refreshContent("/admin/exams");
  if (newId) redirect(`/admin/exams/${newId}`);
  return ok("Exam saved.");
}

// ── Subjects ───────────────────────────────────────────────────────
const subjectSchema = z.object({
  id: uuid.optional().or(z.literal("").transform(() => undefined)),
  examId: uuid,
  name: z.string().trim().min(2, "Required.").max(120),
  slug: z.union([z.literal("").transform(() => undefined), zSlug]).optional(),
  kind: z.enum(["objective", "descriptive"]).optional(),
  /** Absent: leave unchanged. Empty: no marks (e.g. the descriptive section). */
  marks: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v === undefined ? undefined : v ? Number(v) : null))
    .pipe(z.number({ message: "Enter a number." }).int("Whole numbers only.").min(0).max(1000).nullable().optional()),
  sortOrder: zInt(0, 1000).optional(),
});

export async function saveSubject(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await adminGuard();
  const parsed = subjectSchema.safeParse(formObject(formData));
  if (!parsed.success) return invalid(parsed.error);
  const { id, examId, name, sortOrder, kind, marks, slug } = parsed.data;
  const db = getDb();
  try {
    if (id) {
      // Only what the form sent: renaming must not silently change the slug imports rely on.
      await db
        .update(s.subjects)
        .set({
          name,
          ...(slug ? { slug } : {}),
          ...(kind ? { kind } : {}),
          ...(marks !== undefined ? { marks } : {}),
          ...(sortOrder !== undefined ? { sortOrder } : {}),
        })
        .where(and(eq(s.subjects.id, id), eq(s.subjects.examId, examId)));
    } else {
      const [{ m }] = await db.select({ m: max(s.subjects.sortOrder) }).from(s.subjects).where(eq(s.subjects.examId, examId));
      await db.insert(s.subjects).values({
        examId,
        name,
        slug: slug ?? slugify(name),
        kind: kind ?? "objective",
        marks: kind === "descriptive" ? null : (marks ?? null),
        sortOrder: sortOrder ?? (m ?? -1) + 1,
      });
    }
  } catch (err) {
    if (isUniqueViolation(err)) return fail("Another subject in this exam uses that slug.", { slug: "Already in use." });
    throw err;
  }
  await audit({
    action: id ? "admin.subject.update" : "admin.subject.create",
    target: { type: "subject", id: id ?? null },
    summary: `${id ? "Updated" : "Added"} subject ${q(name)}`,
    meta: { examId, slug, kind, marks },
  });
  refreshContent(`/admin/exams/${examId}`);
  return ok(id ? "Subject updated." : "Subject added.");
}

export async function moveSubject(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await adminGuard();
  const parsed = z.object({ id: uuid, dir: z.enum(["up", "down"]) }).safeParse(formObject(formData));
  if (!parsed.success) return fail("Invalid request.");
  const db = getDb();
  const [subject] = await db.select().from(s.subjects).where(eq(s.subjects.id, parsed.data.id));
  if (!subject) return fail("Not found.");
  const siblings = await db
    .select({ id: s.subjects.id })
    .from(s.subjects)
    .where(eq(s.subjects.examId, subject.examId))
    .orderBy(s.subjects.sortOrder, s.subjects.name);
  const ids = siblings.map((x) => x.id);
  const i = ids.indexOf(subject.id);
  const j = parsed.data.dir === "up" ? i - 1 : i + 1;
  if (j < 0 || j >= ids.length) return ok("");
  [ids[i], ids[j]] = [ids[j], ids[i]];
  await db.transaction(async (tx) => {
    for (const [order, sid] of ids.entries()) {
      await tx.update(s.subjects).set({ sortOrder: order }).where(eq(s.subjects.id, sid));
    }
  });
  await audit({ action: "admin.subject.move", target: { type: "subject", id: subject.id }, summary: `Moved subject ${q(subject.name)} ${parsed.data.dir}` });
  refreshContent(`/admin/exams/${subject.examId}`);
  return ok("");
}

export async function deleteSubject(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await adminGuard();
  const id = uuid.safeParse(formData.get("id"));
  if (!id.success) return fail("Invalid request.");
  try {
    const [row] = await getDb()
      .delete(s.subjects)
      .where(eq(s.subjects.id, id.data))
      .returning({ examId: s.subjects.examId, name: s.subjects.name, slug: s.subjects.slug });
    if (row) {
      await audit({ action: "admin.subject.delete", target: { type: "subject", id: id.data }, summary: `Deleted subject ${q(row.name)}`, meta: row });
      refreshContent(`/admin/exams/${row.examId}`);
    }
  } catch (err) {
    if (isFkViolation(err)) {
      return fail("Some questions in this subject are used in tests or attempts. Unpublish its topics instead.");
    }
    throw err;
  }
  return ok("Subject deleted.");
}

// ── Topics ─────────────────────────────────────────────────────────
const topicSchema = z.object({
  id: uuid.optional().or(z.literal("").transform(() => undefined)),
  subjectId: uuid,
  parentId: uuid.optional().or(z.literal("").transform(() => undefined)),
  title: z.string().trim().min(2, "Required.").max(200),
  slug: zSlug,
  contentMd: z.string().max(200_000, "Notes are too long.").default(""),
  sortOrder: zInt(0, 1000).optional(),
  isPublished: zCheckbox,
  links: z.preprocess((v) => {
    try {
      return JSON.parse(String(v ?? "[]"));
    } catch {
      return null;
    }
  }, topicLinksSchema),
});

export async function saveTopic(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await adminGuard();
  const parsed = topicSchema.safeParse(formObject(formData));
  if (!parsed.success) return invalid(parsed.error);
  const { id, sortOrder, parentId, ...rest } = parsed.data;
  const values = { ...rest, parentId: parentId ?? null };
  const db = getDb();
  const [subject] = await db.select({ kind: s.subjects.kind }).from(s.subjects).where(eq(s.subjects.id, values.subjectId));
  if (parentId) {
    // Subtopics go one level deep, inside the same subject.
    const [parent] = await db.select({ subjectId: s.topics.subjectId, parentId: s.topics.parentId }).from(s.topics).where(eq(s.topics.id, parentId));
    if (!parent || parentId === id) return fail("Choose another parent topic.", { parentId: "Not a valid parent." });
    if (parent.parentId) return fail("That topic is itself a subtopic.", { parentId: "Subtopics go one level deep." });
    if (parent.subjectId !== values.subjectId) return fail("The parent topic is in another subject.", { parentId: "Pick a topic of the same subject." });
    if (id) {
      const [child] = await db.select({ id: s.topics.id }).from(s.topics).where(eq(s.topics.parentId, id)).limit(1);
      if (child) return fail("This topic has subtopics, so it can't become a subtopic.", { parentId: "It has subtopics of its own." });
    }
  } else if (id) {
    // Moving a topic to another subject takes its subtopics along.
    await db.update(s.topics).set({ subjectId: values.subjectId }).where(eq(s.topics.parentId, id));
  }
  if (subject?.kind === "descriptive" && RESERVED_TYPE_SLUGS.includes(values.slug)) {
    return fail("That slug is reserved.", { slug: `Can't be ${RESERVED_TYPE_SLUGS.map((x) => `"${x}"`).join(", ")}.` });
  }
  let newId: string | undefined;
  try {
    if (id) {
      await db
        .update(s.topics)
        .set({ ...values, ...(sortOrder !== undefined ? { sortOrder } : {}) })
        .where(eq(s.topics.id, id));
    } else {
      const [{ m }] = await db.select({ m: max(s.topics.sortOrder) }).from(s.topics).where(eq(s.topics.subjectId, values.subjectId));
      [{ id: newId }] = await db
        .insert(s.topics)
        .values({ ...values, sortOrder: sortOrder ?? (m ?? -1) + 1 })
        .returning({ id: s.topics.id });
    }
  } catch (err) {
    if (isUniqueViolation(err)) return fail("That slug is already used by another topic.", { slug: "Already in use." });
    throw err;
  }
  await audit({
    action: id ? "admin.topic.update" : "admin.topic.create",
    target: { type: "topic", id: id ?? newId },
    summary: `${id ? "Updated" : "Created"} topic ${q(values.title)}${values.isPublished ? "" : " (unpublished)"}`,
    meta: { slug: values.slug, subjectId: values.subjectId, parentId: values.parentId, isPublished: values.isPublished, notesChars: values.contentMd.length, links: values.links },
  });
  refreshContent("/admin/exams");
  if (newId) redirect(`/admin/topics/${newId}`);
  return ok("Topic saved.");
}

export async function moveTopic(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await adminGuard();
  const parsed = z.object({ id: uuid, dir: z.enum(["up", "down"]) }).safeParse(formObject(formData));
  if (!parsed.success) return fail("Invalid request.");
  const db = getDb();
  const [topic] = await db.select().from(s.topics).where(eq(s.topics.id, parsed.data.id));
  if (!topic) return fail("Not found.");
  const siblings = await db
    .select({ id: s.topics.id })
    .from(s.topics)
    .where(and(eq(s.topics.subjectId, topic.subjectId), topic.parentId ? eq(s.topics.parentId, topic.parentId) : isNull(s.topics.parentId)))
    .orderBy(s.topics.sortOrder, s.topics.title);
  const ids = siblings.map((x) => x.id);
  const i = ids.indexOf(topic.id);
  const j = parsed.data.dir === "up" ? i - 1 : i + 1;
  if (j < 0 || j >= ids.length) return ok("");
  [ids[i], ids[j]] = [ids[j], ids[i]];
  await db.transaction(async (tx) => {
    for (const [order, tid] of ids.entries()) {
      await tx.update(s.topics).set({ sortOrder: order }).where(eq(s.topics.id, tid));
    }
  });
  await audit({ action: "admin.topic.move", target: { type: "topic", id: topic.id }, summary: `Moved topic ${q(topic.title)} ${parsed.data.dir}` });
  refreshContent("/admin/exams");
  return ok("");
}

export async function deleteTopic(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await adminGuard();
  const id = uuid.safeParse(formData.get("id"));
  if (!id.success) return fail("Invalid request.");
  const db = getDb();
  const files = await db.select({ path: s.topicFiles.storagePath }).from(s.topicFiles).where(eq(s.topicFiles.topicId, id.data));
  let examId: string | undefined;
  try {
    const [row] = await db
      .delete(s.topics)
      .where(eq(s.topics.id, id.data))
      .returning({ subjectId: s.topics.subjectId, title: s.topics.title, slug: s.topics.slug });
    if (row) {
      await audit({
        action: "admin.topic.delete",
        target: { type: "topic", id: id.data },
        summary: `Deleted topic ${q(row.title)}`,
        meta: { slug: row.slug, subjectId: row.subjectId, pdfsRemoved: files.length },
      });
      [{ examId }] = await db.select({ examId: s.subjects.examId }).from(s.subjects).where(eq(s.subjects.id, row.subjectId));
    }
  } catch (err) {
    if (isFkViolation(err)) {
      return fail("Questions in this topic are used in tests or attempts. Unpublish the topic instead.");
    }
    throw err;
  }
  if (files.length) await createAdminClient().storage.from(TOPIC_FILES_BUCKET).remove(files.map((f) => f.path));
  refreshContent("/admin/exams");
  redirect(examId ? `/admin/exams/${examId}` : "/admin/exams");
}

// ── Topic PDFs (uploaded straight from the browser to Storage with a signed URL) ──
const uploadSchema = z.object({
  topicId: uuid,
  fileName: z.string().trim().min(1).max(200),
  size: z.number().int().positive().max(25 * 1024 * 1024, "PDFs must be 25 MB or smaller."),
  type: z.literal("application/pdf", { message: "Only PDF files are allowed." }),
});

export async function createTopicFileUpload(input: unknown) {
  await adminGuard();
  const parsed = uploadSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Invalid file." };
  const safeName = parsed.data.fileName
    .replace(/\.pdf$/i, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60) || "file";
  const path = `${parsed.data.topicId}/${crypto.randomUUID()}-${safeName}.pdf`;
  const { data, error } = await createAdminClient().storage.from(TOPIC_FILES_BUCKET).createSignedUploadUrl(path);
  if (error || !data) return { ok: false as const, error: "Couldn't start the upload. Check the storage bucket." };
  return { ok: true as const, path: data.path, token: data.token };
}

const recordSchema = z.object({
  topicId: uuid,
  path: z.string().min(1).max(300),
  title: z.string().trim().min(1, "Give the PDF a title.").max(200),
  size: z.number().int().positive(),
});

export async function recordTopicFile(input: unknown) {
  await adminGuard();
  const parsed = recordSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Invalid file." };
  if (!parsed.data.path.startsWith(`${parsed.data.topicId}/`)) return { ok: false as const, error: "Invalid path." };

  // Confirm the object really landed in storage before recording it.
  const folder = parsed.data.topicId;
  const name = parsed.data.path.slice(folder.length + 1);
  const { data: listed } = await createAdminClient().storage.from(TOPIC_FILES_BUCKET).list(folder, { search: name });
  if (!listed?.some((o) => o.name === name)) return { ok: false as const, error: "Upload not found. Please try again." };

  const [file] = await getDb()
    .insert(s.topicFiles)
    .values({
      topicId: parsed.data.topicId,
      title: parsed.data.title,
      storagePath: parsed.data.path,
      sizeBytes: parsed.data.size,
    })
    .returning({ id: s.topicFiles.id });
  await audit({
    action: "admin.topic_file.upload",
    target: { type: "topic_file", id: file.id },
    summary: `Uploaded PDF ${q(parsed.data.title)}`,
    meta: { topicId: parsed.data.topicId, sizeBytes: parsed.data.size },
  });
  refreshContent(`/admin/topics/${parsed.data.topicId}`);
  return { ok: true as const };
}

export async function deleteTopicFile(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await adminGuard();
  const id = uuid.safeParse(formData.get("id"));
  if (!id.success) return fail("Invalid request.");
  const [row] = await getDb().delete(s.topicFiles).where(eq(s.topicFiles.id, id.data)).returning();
  if (row) {
    await audit({
      action: "admin.topic_file.delete",
      target: { type: "topic_file", id: row.id },
      summary: `Removed PDF ${q(row.title)}`,
      meta: { topicId: row.topicId, path: row.storagePath },
    });
    await createAdminClient().storage.from(TOPIC_FILES_BUCKET).remove([row.storagePath]);
    refreshContent(`/admin/topics/${row.topicId}`);
  }
  return ok("PDF removed.");
}
