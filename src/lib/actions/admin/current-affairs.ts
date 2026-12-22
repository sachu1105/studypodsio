"use server";

import { and, eq, inArray, isNull } from "drizzle-orm";
import { revalidatePath, revalidateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getDb, schema as s } from "@/db";
import { adminGuard, fail, formObject, invalid, ok, zCheckbox, type ActionState } from "@/lib/admin/action";
import { audit, q } from "@/lib/audit";
import { CA_CATEGORIES, CA_TAG, isIsoDate, todayIST } from "@/lib/ca/constants";
import { buildWeeklyDigest, setDigestPublished } from "@/lib/ca/digest";
import { runDailyIngest } from "@/lib/ca/ingest";
import { siteConfig } from "@/lib/site";

const uuid = z.uuid();
const optionalId = uuid.optional().or(z.literal("").transform(() => undefined));
const httpUrl = z
  .string()
  .trim()
  .max(2000)
  .refine((v) => /^https?:\/\/[^\s]+$/i.test(v) && URL.canParse(v), "Enter a full link starting with https://");
const isoDate = z.string().refine(isIsoDate, "Choose a date.");

function refreshCa() {
  revalidateTag(CA_TAG);
  revalidatePath("/admin/current-affairs", "layout");
}

// ── Items ─────────────────────────────────────────────────────────

const itemSchema = z.object({
  id: optionalId,
  title: z.string().trim().min(5, "Add a title.").max(300),
  summaryMd: z
    .string()
    .trim()
    .min(20, "Write a short summary (3–5 lines).")
    .max(1500, "Keep it short: 3–5 lines, in your own words."),
  category: z.enum(CA_CATEGORIES, { message: "Choose a category." }),
  eventDate: isoDate,
  examTags: z
    .string()
    .default("")
    .transform((v) =>
      [...new Set(v.split(",").map((t) => t.trim().toLowerCase()).filter(Boolean))].slice(0, 10),
    )
    .pipe(z.array(z.string().regex(/^[a-z0-9-]{2,60}$/, "Tags: lowercase words and hyphens, comma separated."))),
  sourceName: z.string().trim().min(2, "Name the source.").max(120),
  sourceUrl: z.union([z.literal("").transform(() => null), httpUrl]),
  publishNow: zCheckbox.optional(),
  /** Set when the story is written from an Inbox entry. */
  rawItemId: optionalId,
});

const mcqDraftSchema = z
  .object({
    questionText: z.string().trim().min(5, "Write the question.").max(1000),
    optionA: z.string().trim().min(1, "Required.").max(300),
    optionB: z.string().trim().min(1, "Required.").max(300),
    optionC: z.string().trim().min(1, "Required.").max(300),
    optionD: z.string().trim().min(1, "Required.").max(300),
    correctOption: z.enum(["a", "b", "c", "d"], { message: "Choose the correct option." }),
    explanation: z.string().trim().max(2000).default(""),
  })
  .superRefine((v, ctx) => {
    const opts = [v.optionA, v.optionB, v.optionC, v.optionD].map((o) => o.toLowerCase());
    if (new Set(opts).size < 4) ctx.addIssue({ code: "custom", path: ["optionD"], message: "Options must all be different." });
  });

/**
 * Optional MCQs typed into the "Write story" form, as fields named mcq.<n>.<field>.
 * Blocks left completely empty are ignored; partly filled ones must be valid.
 */
function parseMcqDrafts(obj: Record<string, FormDataEntryValue>) {
  const blocks = new Map<number, Record<string, string>>();
  for (const [k, v] of Object.entries(obj)) {
    const m = /^mcq\.(\d{1,2})\.(\w+)$/.exec(k);
    if (!m) continue;
    const n = Number(m[1]);
    if (!blocks.has(n)) blocks.set(n, {});
    blocks.get(n)![m[2]] = String(v);
  }
  const mcqs: z.infer<typeof mcqDraftSchema>[] = [];
  const errors: Record<string, string> = {};
  for (const [n, raw] of [...blocks.entries()].sort((a, b) => a[0] - b[0])) {
    if (Object.values(raw).every((v) => !v.trim())) continue;
    const r = mcqDraftSchema.safeParse(raw);
    if (r.success) mcqs.push(r.data);
    else for (const issue of r.error.issues) errors[`mcq.${n}.${issue.path.join(".")}`] ??= issue.message;
  }
  return { mcqs, errors };
}

export async function saveCaItem(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await adminGuard();
  const obj = formObject(formData);
  const parsed = itemSchema.safeParse(obj);
  if (!parsed.success) return invalid(parsed.error);
  const { id, publishNow, rawItemId, ...values } = parsed.data;
  const db = getDb();

  if (id) {
    const [current] = await db.select({ status: s.caItems.status }).from(s.caItems).where(eq(s.caItems.id, id));
    if (!current) return fail("This item no longer exists.");
    if (current.status === "published" && !values.sourceUrl) {
      return fail("Published items need a source link.", { sourceUrl: "Required for published items." });
    }
    await db.update(s.caItems).set(values).where(eq(s.caItems.id, id));
    await audit({ action: "admin.ca_item.update", target: { type: "ca_item", id }, summary: `Updated current-affairs item ${q(values.title)}`, meta: { category: values.category, status: current.status } });
    refreshCa();
    return ok("Saved.");
  }

  if (publishNow && !values.sourceUrl) {
    return fail("Add a source link to publish.", { sourceUrl: "Required to publish." });
  }
  const { mcqs, errors } = parseMcqDrafts(obj);
  if (Object.keys(errors).length) return fail("Please fix the MCQs, or clear the ones you don't want.", errors);

  const status = publishNow ? ("published" as const) : ("draft" as const);
  const created = await db.transaction(async (tx) => {
    if (rawItemId) {
      const [raw] = await tx
        .select({ id: s.caRawItems.id })
        .from(s.caRawItems)
        .where(eq(s.caRawItems.id, rawItemId))
        .for("update");
      if (!raw) return { error: "That inbox item no longer exists." };
      const [taken] = await tx.select({ id: s.caItems.id }).from(s.caItems).where(eq(s.caItems.rawItemId, rawItemId));
      if (taken) return { error: "A story has already been written for this inbox item." };
    }
    const [item] = await tx
      .insert(s.caItems)
      .values({
        ...values,
        rawItemId: rawItemId ?? null,
        examTags: values.examTags.length ? values.examTags : [siteConfig.defaultExamSlug],
        createdBy: "admin",
        status,
        publishedAt: publishNow ? new Date() : null,
      })
      .returning({ id: s.caItems.id });
    if (mcqs.length) {
      await tx.insert(s.caQuestions).values(mcqs.map((m) => ({ ...m, caItemId: item.id, status })));
    }
    if (rawItemId) {
      await tx
        .update(s.caRawItems)
        .set({ processedAt: new Date(), aiRelevant: true, aiReason: "Written up by an admin.", lastError: null })
        .where(eq(s.caRawItems.id, rawItemId));
    }
    return { id: item.id };
  });
  if ("error" in created) return fail(created.error ?? "Couldn't save.");
  await audit({
    action: "admin.ca_item.create",
    target: { type: "ca_item", id: created.id },
    summary: `${publishNow ? "Published" : "Drafted"} current-affairs item ${q(values.title)}${mcqs.length ? ` with ${mcqs.length} MCQs` : ""}`,
    meta: { category: values.category, status, mcqs: mcqs.length, fromInbox: Boolean(rawItemId) },
  });
  refreshCa();
  redirect(`/admin/current-affairs?status=${status}`);
}

// ── Inbox (raw feed entries waiting for an admin) ─────────────────

/** Dismiss inbox entries that aren't worth a story. They stay in the database, marked as skipped. */
export async function dismissRawItems(input: unknown) {
  await adminGuard();
  const parsed = z.object({ ids: z.array(uuid).min(1).max(500) }).safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "Invalid request." };
  const done = await getDb()
    .update(s.caRawItems)
    .set({ processedAt: new Date(), aiRelevant: false, aiReason: "Dismissed by an admin.", lastError: null })
    .where(and(inArray(s.caRawItems.id, parsed.data.ids), isNull(s.caRawItems.processedAt)))
    .returning({ id: s.caRawItems.id });
  await audit({ action: "admin.ca_inbox.dismiss", summary: `Dismissed ${done.length} inbox items`, meta: { ids: done.map((d) => d.id) } });
  refreshCa();
  const n = done.length;
  return { ok: true as const, message: `Dismissed ${n} item${n === 1 ? "" : "s"}.` };
}

const statusInput = z.object({
  ids: z.array(uuid).min(1).max(200),
  status: z.enum(["published", "rejected", "draft"]),
});

/** Approve (publish the item and its MCQs), reject, or move back to draft. Works on one item or many. */
export async function setCaItemStatus(input: unknown) {
  await adminGuard();
  const parsed = statusInput.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "Invalid request." };
  const { ids, status } = parsed.data;
  const db = getDb();

  let skipped = 0;
  let targetIds = ids;
  if (status === "published") {
    const missing = await db
      .select({ id: s.caItems.id })
      .from(s.caItems)
      .where(and(inArray(s.caItems.id, ids), isNull(s.caItems.sourceUrl)));
    const missingIds = new Set(missing.map((m) => m.id));
    targetIds = ids.filter((i) => !missingIds.has(i));
    skipped = missingIds.size;
    if (!targetIds.length) return { ok: false as const, error: "Add a source link before approving." };
  }

  await db.transaction(async (tx) => {
    if (status === "published") {
      // Keep the first publish time; only set it when missing.
      await tx
        .update(s.caItems)
        .set({ status, publishedAt: new Date() })
        .where(and(inArray(s.caItems.id, targetIds), isNull(s.caItems.publishedAt)));
    }
    await tx.update(s.caItems).set({ status }).where(inArray(s.caItems.id, targetIds));
    await tx
      .update(s.caQuestions)
      .set({ status: status === "published" ? "published" : "draft" })
      .where(inArray(s.caQuestions.caItemId, targetIds));
  });
  refreshCa();

  const verb = status === "published" ? "Approved" : status === "rejected" ? "Rejected" : "Moved to drafts";
  const n = targetIds.length;
  await audit({
    action: "admin.ca_item.status",
    target: n === 1 ? { type: "ca_item", id: targetIds[0] } : undefined,
    summary: `${verb} ${n} current-affairs item${n === 1 ? "" : "s"}`,
    meta: { status, ids: targetIds, skippedNoSource: skipped },
  });
  const message = `${verb} ${n} item${n === 1 ? "" : "s"}.${skipped ? ` ${skipped} skipped: add a source link first.` : ""}`;
  return { ok: true as const, message };
}

export async function deleteCaItem(input: unknown) {
  await adminGuard();
  const id = uuid.safeParse((input as { id?: unknown })?.id);
  if (!id.success) return { ok: false as const, error: "Invalid request." };
  const [gone] = await getDb().delete(s.caItems).where(eq(s.caItems.id, id.data)).returning({ title: s.caItems.title, status: s.caItems.status });
  if (gone) await audit({ action: "admin.ca_item.delete", target: { type: "ca_item", id: id.data }, summary: `Deleted current-affairs item ${q(gone.title)}`, meta: gone });
  refreshCa();
  return { ok: true as const, message: "Deleted." };
}

// ── MCQs ──────────────────────────────────────────────────────────

const questionSchema = z
  .object({
    id: optionalId,
    caItemId: uuid,
    questionText: z.string().trim().min(5, "Write the question.").max(1000),
    optionA: z.string().trim().min(1, "Required.").max(300),
    optionB: z.string().trim().min(1, "Required.").max(300),
    optionC: z.string().trim().min(1, "Required.").max(300),
    optionD: z.string().trim().min(1, "Required.").max(300),
    correctOption: z.enum(["a", "b", "c", "d"], { message: "Choose the correct option." }),
    explanation: z.string().trim().max(2000).default(""),
  })
  .superRefine((v, ctx) => {
    const opts = [v.optionA, v.optionB, v.optionC, v.optionD].map((o) => o.toLowerCase());
    if (new Set(opts).size < 4) ctx.addIssue({ code: "custom", path: ["optionD"], message: "Options must all be different." });
  });

export async function saveCaQuestion(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await adminGuard();
  const parsed = questionSchema.safeParse(formObject(formData));
  if (!parsed.success) return invalid(parsed.error);
  const { id, caItemId, ...values } = parsed.data;
  const db = getDb();
  const [item] = await db.select({ status: s.caItems.status }).from(s.caItems).where(eq(s.caItems.id, caItemId));
  if (!item) return fail("This item no longer exists.");
  // An MCQ follows its item: live with a published item, a draft otherwise.
  const status = item.status === "published" ? ("published" as const) : ("draft" as const);

  if (id) {
    await db
      .update(s.caQuestions)
      .set({ ...values, status })
      .where(and(eq(s.caQuestions.id, id), eq(s.caQuestions.caItemId, caItemId)));
  } else {
    await db.insert(s.caQuestions).values({ ...values, caItemId, status });
  }
  await audit({
    action: id ? "admin.ca_question.update" : "admin.ca_question.create",
    target: { type: "ca_question", id: id ?? null },
    summary: `${id ? "Updated" : "Added"} a current-affairs MCQ`,
    meta: { caItemId, question: values.questionText },
  });
  refreshCa();
  return ok(id ? "MCQ saved." : "MCQ added.");
}

export async function deleteCaQuestion(input: unknown) {
  await adminGuard();
  const id = uuid.safeParse((input as { id?: unknown })?.id);
  if (!id.success) return { ok: false as const, error: "Invalid request." };
  const [gone] = await getDb().delete(s.caQuestions).where(eq(s.caQuestions.id, id.data)).returning({ caItemId: s.caQuestions.caItemId, question: s.caQuestions.questionText });
  if (gone) await audit({ action: "admin.ca_question.delete", target: { type: "ca_question", id: id.data }, summary: "Deleted a current-affairs MCQ", meta: gone });
  refreshCa();
  return { ok: true as const, message: "MCQ deleted." };
}

// ── Sources ───────────────────────────────────────────────────────

const sourceSchema = z
  .object({
    id: optionalId,
    name: z.string().trim().min(2, "Add a name.").max(80),
    type: z.enum(["rss", "manual"]),
    url: z.union([z.literal("").transform(() => null), httpUrl]),
    attributionText: z.string().trim().min(5, "Say how items are credited, e.g. “Summarised from PIB releases”.").max(300),
    isGovernment: zCheckbox,
  })
  .refine((v) => v.type !== "rss" || v.url, { message: "RSS sources need the feed link.", path: ["url"] });

export async function saveCaSource(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await adminGuard();
  const parsed = sourceSchema.safeParse(formObject(formData));
  if (!parsed.success) return invalid(parsed.error);
  const { id, ...values } = parsed.data;
  const db = getDb();
  if (id) await db.update(s.caSources).set(values).where(eq(s.caSources.id, id));
  else await db.insert(s.caSources).values(values);
  await audit({ action: id ? "admin.ca_source.update" : "admin.ca_source.create", target: { type: "ca_source", id: id ?? null }, summary: `${id ? "Updated" : "Added"} news source ${q(values.name)}`, meta: { type: values.type, url: values.url } });
  refreshCa();
  return ok(id ? "Source saved." : "Source added.");
}

export async function toggleCaSource(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await adminGuard();
  const parsed = z.object({ id: uuid, active: z.enum(["true", "false"]) }).safeParse(formObject(formData));
  if (!parsed.success) return fail("Invalid request.");
  const isActive = parsed.data.active === "true";
  const [src] = await getDb().update(s.caSources).set({ isActive }).where(eq(s.caSources.id, parsed.data.id)).returning({ name: s.caSources.name });
  await audit({ action: "admin.ca_source.toggle", target: { type: "ca_source", id: parsed.data.id }, summary: `Turned ${isActive ? "on" : "off"} news source ${q(src?.name)}` });
  refreshCa();
  return ok(isActive ? "Source turned on." : "Source turned off.");
}

/** Runs a smaller ingestion inline (the page allows up to 5 minutes). */
export async function runIngestNow(_prev: ActionState): Promise<ActionState> {
  await adminGuard();
  const { stats, errors } = await runDailyIngest({ maxItems: 20, timeBudgetMs: 120_000 });
  refreshCa();
  const parts = [
    `${stats.newItems} new from ${stats.sources} feed${stats.sources === 1 ? "" : "s"}`,
    stats.llm === "disabled"
      ? "new items are in the Inbox"
      : stats.llm === "not_configured"
        ? "AI has no key (add ANTHROPIC_API_KEY or turn AI off)"
        : `${stats.drafts} drafts, ${stats.skipped} skipped`,
  ];
  if (stats.llm === "halted") parts.push("AI paused (rate limit or key problem)");
  const message = `Ingestion finished: ${parts.join(", ")}.`;
  await audit({ action: "admin.ca.ingest", ok: errors.length === 0, summary: "Ran news ingestion by hand", meta: { stats, errors: errors.slice(0, 5) } });
  return errors.length ? fail(`${message} ${errors.length} problem${errors.length === 1 ? "" : "s"}: ${errors[0]}`) : ok(message);
}

// ── Weekly digests ────────────────────────────────────────────────

export async function buildDigestNow(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await adminGuard();
  const week = String(formData.get("week") ?? "") || todayIST();
  if (!isIsoDate(week)) return fail("Choose a date in the week.", { week: "Choose a date." });
  const r = await buildWeeklyDigest({ weekStart: week, autoPublish: false });
  await audit({ action: "admin.ca_digest.build", target: { type: "ca_digest", id: r.slug }, summary: `${r.created ? "Built" : "Rebuilt"} weekly digest ${r.slug} (${r.itemCount} items)`, meta: { week, notes: r.notes } });
  revalidatePath("/admin/current-affairs", "layout");
  const base = `${r.created ? "Built" : "Rebuilt"} ${r.slug}: ${r.itemCount} items.`;
  return ok(r.notes.length ? `${base} ${r.notes.join(" ")}` : base);
}

export async function setDigestPublishedAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await adminGuard();
  const parsed = z.object({ id: uuid, publish: z.enum(["true", "false"]) }).safeParse(formObject(formData));
  if (!parsed.success) return fail("Invalid request.");
  const digest = await setDigestPublished(parsed.data.id, parsed.data.publish === "true");
  if (!digest) return fail("This digest no longer exists.");
  await audit({ action: "admin.ca_digest.publish", target: { type: "ca_digest", id: parsed.data.id }, summary: digest.isPublished ? "Published a weekly digest" : "Unpublished a weekly digest" });
  revalidatePath("/admin/current-affairs", "layout");
  return ok(digest.isPublished ? "Digest published." : "Digest unpublished.");
}
