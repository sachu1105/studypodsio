import "server-only";

import { desc, eq } from "drizzle-orm";
import { unstable_cache } from "next/cache";
import { getDb, isDbConfigured, schema as s } from "@/db";
import { CA_TAG } from "@/lib/ca/constants";
import { pgCode } from "@/lib/db-errors";
import type { YearEdition } from "./types";

const load = unstable_cache(
  async (): Promise<YearEdition[]> => {
    const rows = await getDb()
      .select()
      .from(s.caYearEditions)
      .where(eq(s.caYearEditions.isPublished, true))
      .orderBy(desc(s.caYearEditions.year));
    return rows.map((r) => ({
      ...r.content,
      year: r.year,
      published: r.createdAt.toISOString(),
      updated: r.updatedAt.toISOString(),
    }));
  },
  ["ca-year-editions"],
  { tags: [CA_TAG], revalidate: 3600 },
);

/** Published year-end editions, newest first. */
export async function getYearEditions(): Promise<YearEdition[]> {
  if (!isDbConfigured) return [];
  try {
    return await load();
  } catch (err) {
    // The site can go live before `pnpm db:migrate` has added the table; daily current affairs must keep working.
    if (pgCode(err) === "42P01") return [];
    throw err;
  }
}
