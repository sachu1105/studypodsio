"use server";

import { z } from "zod";
import { getDb, schema as s } from "@/db";
import { adminGuard, fail, formObject, invalid, ok, pgCode, refreshContent, type ActionState } from "@/lib/admin/action";
import { audit } from "@/lib/audit";
import { isIsoDate, todayIST } from "@/lib/ca/constants";
import { hrefSchema } from "@/lib/topic-links";

const announcementSchema = z
  .object({
    show: z.enum(["countdown", "message", "off"], "Choose what to show."),
    announcement: z.string().trim().max(300, "Keep it under 300 characters.").default(""),
    /** "other" when the admin chose to type an address. */
    linkPage: z.string().default(""),
    href: z.preprocess((v) => v || undefined, hrefSchema.optional()).transform((v) => v ?? ""),
    until: z.string().default("").refine((v) => !v || isIsoDate(v), "Choose a date."),
  })
  .superRefine((v, ctx) => {
    if (v.show !== "off" && v.linkPage === "other" && !v.href) ctx.addIssue({ code: "custom", path: ["href"], message: "Write the address, or choose No link." });
    if (v.show !== "message") return;
    if (!v.announcement) ctx.addIssue({ code: "custom", path: ["announcement"], message: "Write the message." });
    if (v.until && v.until < todayIST()) ctx.addIssue({ code: "custom", path: ["until"], message: "That day has passed, so nobody would see it." });
  });

export async function saveAnnouncement(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await adminGuard();
  const parsed = announcementSchema.safeParse(formObject(formData));
  if (!parsed.success) return invalid(parsed.error);
  const { show, announcement, href, until } = parsed.data;
  const set = {
    announcement,
    announcementActive: show !== "off",
    banner: { mode: show === "off" ? (announcement ? "message" : "countdown") : show, href, until },
  };
  try {
    await getDb()
      .insert(s.siteSettings)
      .values({ id: 1, ...set })
      .onConflictDoUpdate({ target: s.siteSettings.id, set });
  } catch (err) {
    if (pgCode(err) === "42703") return fail("The database isn't ready for this yet. Run the latest migration (pnpm db:migrate) first.");
    throw err;
  }
  await audit({
    action: "admin.settings.update",
    target: { type: "site_settings", id: "1" },
    summary: show === "off" ? "Turned the announcement off" : `Updated the announcement (${show === "countdown" ? "countdown" : "own message"})`,
    meta: { show, announcement, href, until },
  });
  refreshContent("/", "/admin/settings");
  return ok(show === "off" ? "Announcement turned off." : "Announcement saved. The site is updated.");
}

const keyDatesSchema = z.object({ keyDatesMd: z.string().max(5000, "That is too long. Keep it under 5,000 characters.").default("") });

export async function saveKeyDates(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await adminGuard();
  const parsed = keyDatesSchema.safeParse(formObject(formData));
  if (!parsed.success) return invalid(parsed.error);
  // Browsers send line breaks as \r\n.
  const keyDatesMd = parsed.data.keyDatesMd.replace(/\r\n?/g, "\n").trim();
  await getDb()
    .insert(s.siteSettings)
    .values({ id: 1, keyDatesMd })
    .onConflictDoUpdate({ target: s.siteSettings.id, set: { keyDatesMd } });
  await audit({
    action: "admin.settings.update",
    target: { type: "site_settings", id: "1" },
    summary: "Updated the key dates",
    meta: { keyDatesChars: keyDatesMd.length },
  });
  refreshContent("/", "/admin/settings");
  return ok("Key dates saved. The site is updated.");
}
