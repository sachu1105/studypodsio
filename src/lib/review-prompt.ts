import "server-only";

import { and, eq, isNotNull, sql } from "drizzle-orm";
import { getDb, schema as s } from "@/db";

/** How long after a rated letter we stay quiet. */
const QUIET_DAYS = 180;

/**
 * Ask this student for a rating? Only when they haven't sent a letter with a rating recently. The card itself
 * also respects a "Not now" (kept in the browser for 30 days), so this is only the server half of the rule.
 */
export async function shouldAskForReview(userId: string): Promise<boolean> {
  const [rated] = await getDb()
    .select({ id: s.feedback.id })
    .from(s.feedback)
    .where(
      and(
        eq(s.feedback.userId, userId),
        isNotNull(s.feedback.rating),
        sql`${s.feedback.createdAt} > now() - make_interval(days => ${QUIET_DAYS})`,
      ),
    )
    .limit(1);
  return !rated;
}
