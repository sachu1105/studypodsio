import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb, schema as s } from "@/db";
import { isIsoDate } from "@/lib/ca/constants";
import { audit } from "@/lib/audit";
import { isAuthorizedCron } from "@/lib/ca/cron-auth";
import { buildWeeklyDigest } from "@/lib/ca/digest";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * Weekly (Monday 6 AM IST): build last week's digest; publish it when it has enough items.
 * `?week=YYYY-MM-DD` rebuilds the week containing that date instead. Safe to re-run.
 */
export async function GET(request: Request) {
  if (!isAuthorizedCron(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const week = new URL(request.url).searchParams.get("week");
  if (week !== null && !isIsoDate(week)) {
    return NextResponse.json({ error: "week must be YYYY-MM-DD" }, { status: 400 });
  }

  const db = getDb();
  const [run] = await db.insert(s.caJobRuns).values({ job: "weekly" }).returning({ id: s.caJobRuns.id });
  try {
    const result = await buildWeeklyDigest({ weekStart: week ?? undefined, autoPublish: true });
    await db
      .update(s.caJobRuns)
      .set({ finishedAt: new Date(), ok: true, stats: result })
      .where(eq(s.caJobRuns.id, run.id));
    await audit({
      action: "system.cron.ca_weekly",
      actor: null,
      target: { type: "ca_digest", id: result.slug },
      summary: `Weekly digest ${result.slug}: ${result.itemCount} items`,
      meta: { ...result },
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("[current-affairs] weekly digest failed", error);
    await db
      .update(s.caJobRuns)
      .set({ finishedAt: new Date(), ok: false, errors: [message] })
      .where(eq(s.caJobRuns.id, run.id));
    await audit({ action: "system.cron.ca_weekly", actor: null, ok: false, summary: "Weekly digest failed", meta: { error: message } });
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
