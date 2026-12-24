"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb, schema as s } from "@/db";
import { adminGuard, fail, formObject, ok, type ActionState } from "@/lib/admin/action";
import { audit } from "@/lib/audit";

export async function setFeedbackRead(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await adminGuard();
  const parsed = z.object({ id: z.uuid(), read: z.enum(["yes", "no"]) }).safeParse(formObject(formData));
  if (!parsed.success) return fail("Invalid request.");
  const read = parsed.data.read === "yes";
  await getDb()
    .update(s.feedback)
    .set({ readAt: read ? new Date() : null })
    .where(eq(s.feedback.id, parsed.data.id));
  await audit({
    action: "admin.feedback.read",
    target: { type: "feedback", id: parsed.data.id },
    summary: `Marked a letter ${read ? "read" : "unread"}`,
  });
  revalidatePath("/admin", "layout");
  return ok(read ? "Marked as read." : "Marked as unread.");
}

export async function deleteFeedback(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await adminGuard();
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) return fail("Invalid request.");
  await getDb().delete(s.feedback).where(eq(s.feedback.id, id.data));
  await audit({ action: "admin.feedback.delete", target: { type: "feedback", id: id.data }, summary: "Deleted a letter" });
  revalidatePath("/admin", "layout");
  return ok("Letter deleted.");
}
