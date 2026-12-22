"use server";

import { audit } from "@/lib/audit";
import { adminGuard, ok, refreshContent, type ActionState } from "@/lib/admin/action";

/** Clears the cached public content (e.g. after editing the database directly or re-seeding). */
export async function refreshSiteContent(_prev: ActionState): Promise<ActionState> {
  await adminGuard();
  refreshContent("/", "/exams/[examSlug]");
  await audit({ action: "admin.site.refresh", summary: "Refreshed the cached site content" });
  return ok("Site content refreshed.");
}
