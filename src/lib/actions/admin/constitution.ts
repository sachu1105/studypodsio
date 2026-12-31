"use server";

import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema as s } from "@/db";
import { adminGuard, fail, formObject, invalid, ok, pgCode, refreshContent, type ActionState } from "@/lib/admin/action";
import { audit } from "@/lib/audit";
import { builtInArticle } from "@/lib/constitution";
import { articleHref } from "@/lib/constitution/href";

const text = (max: number) => z.string().trim().max(max, `Keep it under ${max.toLocaleString("en-IN")} characters.`).default("");
const schema = z.object({
  articleId: z.string().refine((id) => Boolean(builtInArticle(id)), "There is no such Article."),
  gist: text(600),
  keys: text(500),
  tip: text(300),
  note: text(1000),
  // Leading spaces are the indent, so only the end is trimmed.
  bodyText: z
    .string()
    .transform((v) => v.replace(/\r\n/g, "\n").trimEnd())
    .pipe(z.string().max(40_000, "Keep it under 40,000 characters."))
    .default(""),
});

/** Saves only what differs from the built-in version. Everything cleared: the row goes and the original shows. */
export async function saveArticle(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await adminGuard();
  const parsed = schema.safeParse(formObject(formData));
  if (!parsed.success) return invalid(parsed.error);
  const { articleId, ...values } = parsed.data;
  const db = getDb();
  try {
    if (Object.values(values).some(Boolean)) {
      const set = { ...values, updatedAt: new Date() };
      await db.insert(s.constitutionEdits).values({ articleId, ...set }).onConflictDoUpdate({ target: s.constitutionEdits.articleId, set });
    } else await db.delete(s.constitutionEdits).where(eq(s.constitutionEdits.articleId, articleId));
  } catch (err) {
    if (pgCode(err) === "42P01") return fail("The database isn't ready for this yet. Run the latest migration (pnpm db:migrate) first.");
    throw err;
  }
  await audit({
    action: "admin.constitution.update",
    target: { type: "article", id: articleId },
    summary: `Updated Article ${articleId} of the Constitution`,
    meta: { changed: Object.entries(values).filter(([, v]) => v).map(([k]) => k) },
  });
  refreshContent(articleHref(articleId), "/constitution", "/api/constitution", "/admin/constitution", `/admin/constitution/${articleId}`);
  return ok(`Article ${articleId} saved.`);
}
