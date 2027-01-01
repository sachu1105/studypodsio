import "server-only";

import { eq } from "drizzle-orm";
import { unstable_cache } from "next/cache";
import { getDb, isDbConfigured, schema as s } from "@/db";
import { todayIST } from "@/lib/ca/constants";
import { CONTENT_TAG } from "@/lib/content";
import { pgCode } from "@/lib/db-errors";
import { CHECKED_ON, ENTRIES, FACTS } from "./content";
import { entrySchema, factsSchema, toFact, type Area, type Entry, type Fact } from "./types";

export const SPACE_GUIDE = "space-missiles";
export const factsId = (area: Area) => `facts-${area}`;
export const builtInEntry = (id: string) => ENTRIES.find((e) => e.id === id);

export type SavedRow = { id: string; content: unknown; isHidden: boolean; updatedAt: string };

/** What the admin changed, hid or added. */
export async function readSavedRows(): Promise<SavedRow[]> {
  if (!isDbConfigured) return [];
  try {
    const rows = await getDb().select().from(s.guideEntries).where(eq(s.guideEntries.guide, SPACE_GUIDE)).orderBy(s.guideEntries.createdAt);
    return rows.map((r) => ({ id: r.id, content: r.content, isHidden: r.isHidden, updatedAt: r.updatedAt.toISOString() }));
  } catch (err) {
    // Deployed before its migration ran (undefined_table): the built-in version still shows.
    if (pgCode(err) === "42P01") return [];
    throw err;
  }
}
const cachedRows = unstable_cache(readSavedRows, ["guide-entries-space"], { tags: [CONTENT_TAG], revalidate: 3600 });

export type AdminEntry = Entry & { hidden: boolean; state: "original" | "edited" | "added" };

/** Built-in entries with the admin's version in their place, then the ones the admin added. */
export function mergeEntries(rows: SavedRow[]): AdminEntry[] {
  const saved = new Map(rows.map((r) => [r.id, r]));
  const read = (r: SavedRow) => entrySchema.safeParse(r.content).data;
  const built = ENTRIES.map((e): AdminEntry => {
    const row = saved.get(e.id);
    const content = row && read(row);
    return { ...e, ...content, hidden: row?.isHidden ?? false, state: content ? "edited" : "original" };
  });
  const added = rows.flatMap((r): AdminEntry[] => {
    const content = builtInEntry(r.id) ? undefined : read(r);
    return content ? [{ ...content, id: r.id, hidden: r.isHidden, state: "added" }] : [];
  });
  return [...built, ...added];
}

export function readFacts(rows: SavedRow[], area: Area): string[] {
  return factsSchema.safeParse(rows.find((r) => r.id === factsId(area))?.content).data?.lines ?? FACTS[area];
}

export type SpaceGuide = { entries: Entry[]; facts: Record<Area, Fact[]>; updated: string };

export async function getSpaceGuide(): Promise<SpaceGuide> {
  const rows = await cachedRows();
  const entries = mergeEntries(rows)
    .filter((e) => !e.hidden)
    .map(({ hidden: _hidden, state: _state, ...e }) => e)
    // Stable: entries from the same year keep their order.
    .sort((a, b) => (a.year ?? 0) - (b.year ?? 0));
  const edited = rows.map((r) => todayIST(new Date(r.updatedAt)));
  return {
    entries,
    facts: { space: readFacts(rows, "space").map(toFact), missiles: readFacts(rows, "missiles").map(toFact) },
    updated: [CHECKED_ON, ...edited].sort().at(-1)!,
  };
}
