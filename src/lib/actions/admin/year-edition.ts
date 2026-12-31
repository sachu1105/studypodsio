"use server";

import { eq } from "drizzle-orm";
import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";
import { getDb, schema as s } from "@/db";
import { adminGuard, fail, formObject, ok, type ActionState } from "@/lib/admin/action";
import { audit } from "@/lib/audit";
import { CA_TAG } from "@/lib/ca/constants";
import { storyCount } from "@/lib/ca/years";
import { mergeYear, parseYearFile, type YearChanges } from "@/lib/ca/years/format";

function refresh() {
  revalidateTag(CA_TAG);
  revalidatePath("/admin/current-affairs", "layout");
}

const inputSchema = z.object({
  text: z.string().max(2_000_000),
  replace: z.boolean(),
  publish: z.boolean(),
  /** false only checks the file and says what would change. */
  save: z.boolean(),
});

export type YearUploadResult =
  | { ok: false; errors: string[] }
  | { ok: true; saved: boolean; year: number; isNew: boolean; published: boolean; total: number; changes: YearChanges };

export async function uploadYearEdition(input: z.input<typeof inputSchema>): Promise<YearUploadResult> {
  await adminGuard();
  const args = inputSchema.safeParse(input);
  if (!args.success) return { ok: false, errors: ["The file is too big or could not be read."] };
  const { text, replace, publish, save } = args.data;
  const parsed = parseYearFile(text);
  if (!parsed.ok) return parsed;
  const { year } = parsed.file;

  const result = await getDb().transaction(async (tx): Promise<YearUploadResult> => {
    const [row] = await tx.select().from(s.caYearEditions).where(eq(s.caYearEditions.year, year)).for("update");
    const merged = mergeYear(row?.content ?? null, parsed.file, replace);
    if ("error" in merged) return { ok: false, errors: [merged.error] };
    const { content, changes } = merged;
    // An edition that is already live stays live.
    const isPublished = publish || Boolean(row?.isPublished);
    if (save) {
      await tx
        .insert(s.caYearEditions)
        .values({ year, content, isPublished })
        .onConflictDoUpdate({ target: s.caYearEditions.year, set: { content, isPublished, updatedAt: new Date() } });
    }
    return { ok: true, saved: save, year, isNew: !row, published: isPublished, total: storyCount(content), changes };
  });

  if (save && result.ok) {
    const c = result.changes;
    await audit({
      action: "admin.ca_year.upload",
      target: { type: "ca_year_edition", id: String(year) },
      summary: `Uploaded the ${year} year-end edition: ${c.added.length} added, ${c.updated.length} updated, ${c.removed.length} removed`,
    });
    refresh();
  }
  return result;
}

export async function setYearPublished(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await adminGuard();
  const parsed = z.object({ year: z.coerce.number().int(), publish: z.enum(["true", "false"]) }).safeParse(formObject(formData));
  if (!parsed.success) return fail("Invalid request.");
  const isPublished = parsed.data.publish === "true";
  const [row] = await getDb()
    .update(s.caYearEditions)
    .set({ isPublished })
    .where(eq(s.caYearEditions.year, parsed.data.year))
    .returning({ year: s.caYearEditions.year });
  if (!row) return fail("This edition no longer exists.");
  await audit({
    action: "admin.ca_year.publish",
    target: { type: "ca_year_edition", id: String(row.year) },
    summary: `${isPublished ? "Published" : "Unpublished"} the ${row.year} year-end edition`,
  });
  refresh();
  return ok(isPublished ? "Edition published." : "Edition unpublished.");
}
