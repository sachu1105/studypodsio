"use server";

import { getDb, schema as s } from "@/db";
import { adminGuard, fail, formObject, invalid, ok, pgCode, refreshContent, type ActionState } from "@/lib/admin/action";
import { audit } from "@/lib/audit";
import { homeCopyFields, homeCopySchema } from "@/lib/home-copy";

export async function saveHomeCopy(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await adminGuard();
  const parsed = homeCopySchema.safeParse(formObject(formData));
  if (!parsed.success) return invalid(parsed.error);
  const homeCopy = parsed.data;
  try {
    await getDb()
      .insert(s.siteSettings)
      .values({ id: 1, homeCopy })
      .onConflictDoUpdate({ target: s.siteSettings.id, set: { homeCopy } });
  } catch (err) {
    if (pgCode(err) === "42703") return fail("The database isn't ready for this yet. Run the latest migration (pnpm db:migrate) first.");
    throw err;
  }
  await audit({
    action: "admin.settings.update",
    target: { type: "site_settings", id: "1" },
    summary: "Updated the home page wording",
    meta: { changed: homeCopyFields.filter((f) => homeCopy[f]) },
  });
  refreshContent("/", "/admin/home");
  return ok("Home page saved.");
}
