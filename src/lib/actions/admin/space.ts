"use server";

import { and, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { getDb, schema as s } from "@/db";
import { adminGuard, fail, formObject, invalid, ok, pgCode, refreshContent, zCheckbox, type ActionState } from "@/lib/admin/action";
import { audit } from "@/lib/audit";
import { builtInEntry, factsId, readSavedRows, SPACE_GUIDE } from "@/lib/guides/space";
import { AREAS, entrySchema, factsSchema, type Area } from "@/lib/guides/space/types";
import { slugify } from "@/lib/utils";

const NOT_READY = "The database isn't ready for this yet. Run the latest migration (pnpm db:migrate) first.";
const refresh = (id?: string) => refreshContent("/guides/space", "/guides/missiles", "/sitemap.xml", "/admin/space", ...(id ? [`/admin/space/${id}`] : []));
const rowIs = (id: string) => and(eq(s.guideEntries.guide, SPACE_GUIDE), eq(s.guideEntries.id, id));
const num = (v: FormDataEntryValue | undefined) => (String(v ?? "").trim() ? Number(v) : null);

async function save(id: string, content: unknown, isHidden = false) {
  const set = { content, isHidden, updatedAt: new Date() };
  await getDb()
    .insert(s.guideEntries)
    .values({ guide: SPACE_GUIDE, id, ...set })
    .onConflictDoUpdate({ target: [s.guideEntries.guide, s.guideEntries.id], set });
}

/** Saves a card. No id: a new one, named after its title. */
export async function saveSpaceEntry(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await adminGuard();
  const raw = formObject(formData);
  const parsed = entrySchema.safeParse({
    ...raw,
    year: num(raw.year),
    km: num(raw.km),
    planned: zCheckbox.parse(raw.planned),
    asked: String(raw.asked ?? "")
      .split(/[\s,]+/)
      .filter(Boolean)
      .map(Number),
  });
  if (!parsed.success) {
    const state = invalid(parsed.error);
    // A wrong year in the list is reported under the list's own field.
    const asked = Object.keys(state.errors ?? {}).some((k) => k.startsWith("asked"));
    return asked ? { ...state, errors: { ...state.errors, asked: "Years only, for example 2022, 2024." } } : state;
  }
  const isNew = !raw.id;
  const id = isNew ? slugify(parsed.data.name) : String(raw.id);
  try {
    const rows = await readSavedRows();
    const exists = Boolean(builtInEntry(id)) || rows.some((r) => r.id === id);
    if (isNew && (exists || id === "new" || id.startsWith("facts-"))) return fail("There is already a card with that name.", { name: "Already used." });
    if (!isNew && !exists) return fail("That card no longer exists. Go back to the list.");
    await save(id, parsed.data, zCheckbox.parse(raw.isHidden));
  } catch (err) {
    if (pgCode(err) === "42P01") return fail(NOT_READY);
    throw err;
  }
  await audit({
    action: isNew ? "admin.space.create" : "admin.space.update",
    target: { type: "guide_entry", id },
    summary: `${isNew ? "Added" : "Updated"} ${parsed.data.name} in Space & Missiles`,
  });
  refresh(id);
  if (isNew) redirect(`/admin/space/${id}`);
  return ok(`${parsed.data.name} saved.`);
}

/** A built-in card goes back to its original; one the admin added is deleted. */
export async function resetSpaceEntry(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await adminGuard();
  const id = String(formData.get("id") ?? "");
  const original = builtInEntry(id);
  const [gone] = await getDb().delete(s.guideEntries).where(rowIs(id)).returning({ id: s.guideEntries.id });
  if (gone) {
    await audit({
      action: original ? "admin.space.reset" : "admin.space.delete",
      target: { type: "guide_entry", id },
      summary: original ? `Put back the original ${original.name} in Space & Missiles` : `Deleted ${id} from Space & Missiles`,
    });
    refresh(id);
  }
  redirect("/admin/space");
}

/** The short list at the top of a tab, one fact per line. Cleared: the built-in list comes back. */
export async function saveSpaceFacts(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await adminGuard();
  const area = String(formData.get("area")) as Area;
  if (!(area in AREAS)) return fail("Choose Space or Missiles.");
  const lines = String(formData.get("lines") ?? "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  try {
    if (lines.length) {
      const parsed = factsSchema.safeParse({ lines });
      if (!parsed.success) {
        const [issue] = parsed.error.issues;
        const at = issue.path[1];
        return fail("Please fix the highlighted fields.", { lines: typeof at === "number" ? `Line ${at + 1} is too long. Keep it under 300 characters.` : issue.message });
      }
      await save(factsId(area), parsed.data);
    } else await getDb().delete(s.guideEntries).where(rowIs(factsId(area)));
  } catch (err) {
    if (pgCode(err) === "42P01") return fail(NOT_READY);
    throw err;
  }
  await audit({ action: "admin.space.facts", target: { type: "guide_entry", id: factsId(area) }, summary: `Updated the ${AREAS[area]} facts in Space & Missiles` });
  refresh();
  return ok(`${AREAS[area]} facts saved.`);
}
