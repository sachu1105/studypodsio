"use server";

import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema as s } from "@/db";
import { audit } from "@/lib/audit";
import { adminGuard, fail, formObject, ok, refreshContent, type ActionState } from "@/lib/admin/action";

export async function setReportStatus(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await adminGuard();
  const parsed = z
    .object({ id: z.uuid(), status: z.enum(["open", "resolved", "dismissed"]) })
    .safeParse(formObject(formData));
  if (!parsed.success) return fail("Invalid request.");
  await getDb()
    .update(s.questionReports)
    .set({ status: parsed.data.status, resolvedAt: parsed.data.status === "open" ? null : new Date() })
    .where(eq(s.questionReports.id, parsed.data.id));
  await audit({
    action: "admin.report.status",
    target: { type: "question_report", id: parsed.data.id },
    summary: `Marked a question report ${parsed.data.status}`,
    meta: { status: parsed.data.status },
  });
  refreshContent("/admin/reports");
  return ok(parsed.data.status === "open" ? "Reopened." : parsed.data.status === "resolved" ? "Marked fixed." : "Dismissed.");
}
