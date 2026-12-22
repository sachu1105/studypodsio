import { NextResponse, type NextRequest } from "next/server";
import { dateTimeFmt } from "@/lib/admin/format";
import { activityFilterSchema, exportActivity, EXPORT_LIMIT } from "@/lib/admin/users";
import { audit } from "@/lib/audit";
import { getProfile, getUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

/** A cell for Excel/Sheets: quoted, and never read as a formula (=, +, -, @ at the start). */
function cell(v: unknown) {
  let s = v == null ? "" : typeof v === "object" ? JSON.stringify(v) : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

/** GET /admin/activity/export?<same filters as the page> → CSV of up to 20,000 entries. */
export async function GET(req: NextRequest) {
  // Route handlers can't use notFound(): answer 404 ourselves so /admin stays unadvertised.
  const user = await getUser();
  const profile = user ? await getProfile() : null;
  if (profile?.role !== "admin") return new NextResponse("Not found", { status: 404 });

  const f = activityFilterSchema.parse(Object.fromEntries(req.nextUrl.searchParams));
  const rows = await exportActivity({ ...f, page: undefined });

  const header = ["time_utc", "time_ist", "category", "action", "ok", "user_email", "user_id", "user_role", "target_type", "target_id", "summary", "ip", "user_agent", "data"];
  const lines = [header.join(",")];
  for (const r of rows) {
    lines.push(
      [
        r.createdAt.toISOString(),
        dateTimeFmt.format(r.createdAt),
        r.category,
        r.action,
        r.ok ? "yes" : "no",
        r.actorEmail,
        r.actorId,
        r.actorRole,
        r.targetType,
        r.targetId,
        r.summary,
        r.ip,
        r.userAgent,
        r.metadata && Object.keys(r.metadata).length ? r.metadata : "",
      ]
        .map(cell)
        .join(","),
    );
  }

  await audit({
    action: "admin.audit.export",
    summary: `Exported ${rows.length} activity entries as CSV${rows.length >= EXPORT_LIMIT ? " (limit reached)" : ""}`,
    meta: { filters: { ...f, page: undefined }, rows: rows.length },
  });

  const stamp = new Date().toISOString().slice(0, 10);
  // BOM so Excel opens it as UTF-8 (₹, Malayalam).
  return new NextResponse(`﻿${lines.join("\r\n")}\r\n`, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="studypods-activity-${stamp}.csv"`,
      "cache-control": "no-store",
    },
  });
}
