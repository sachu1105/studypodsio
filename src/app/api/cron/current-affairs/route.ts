import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { audit } from "@/lib/audit";
import { isAuthorizedCron } from "@/lib/ca/cron-auth";
import { CA_TAG } from "@/lib/ca/constants";
import { runDailyIngest } from "@/lib/ca/ingest";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Daily: fetch RSS sources, triage new items with the AI, save drafts for admin review. Safe to re-run. */
export async function GET(request: Request) {
  if (!isAuthorizedCron(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const result = await runDailyIngest();
  await audit({
    action: "system.cron.ca_daily",
    actor: null,
    ok: result.ok,
    summary: `Daily news ingestion: ${result.stats.newItems} new items`,
    meta: { stats: result.stats, errors: result.errors.slice(0, 5) },
  });
  // Drafts aren't public, but the admin queue reads through the same cache tag.
  revalidateTag(CA_TAG);
  return NextResponse.json(result, { status: result.ok ? 200 : 207 });
}
