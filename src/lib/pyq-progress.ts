import "server-only";

import { and, asc, eq } from "drizzle-orm";
import { getDb, schema as s } from "@/db";
import { finaliseExpiredAttempts } from "@/lib/tests";

/** How far a student is with one paper. Scores are null on a descriptive paper they haven't marked yet. */
export type PaperStatus = {
  /** An attempt they can go back to, with the minutes left on its clock. */
  open: { minutesLeft: number } | null;
  attempts: number;
  best: { score: number; max: number } | null;
  lastId: string | null;
};

/** The student's own attempts, by paper id. Papers they never opened are missing. */
export async function getPaperStatuses(userId: string): Promise<Map<string, PaperStatus>> {
  await finaliseExpiredAttempts(userId);
  const rows = await getDb()
    .select({
      paperId: s.tests.pyqPaperId,
      id: s.attempts.id,
      expiresAt: s.attempts.expiresAt,
      submittedAt: s.attempts.submittedAt,
      score: s.attempts.score,
      max: s.attempts.maxScore,
    })
    .from(s.attempts)
    .innerJoin(s.tests, eq(s.tests.id, s.attempts.testId))
    .innerJoin(s.pyqPapers, eq(s.pyqPapers.id, s.tests.pyqPaperId))
    .where(and(eq(s.attempts.userId, userId), eq(s.pyqPapers.isPublished, true)))
    .orderBy(asc(s.attempts.startedAt));
  const byPaper = new Map<string, PaperStatus>();
  for (const r of rows) {
    const st = byPaper.get(r.paperId!) ?? { open: null, attempts: 0, best: null, lastId: null };
    if (!r.submittedAt) st.open = { minutesLeft: Math.max(0, Math.ceil((r.expiresAt.getTime() - Date.now()) / 60_000)) };
    else {
      st.attempts++;
      st.lastId = r.id;
      if (r.score != null && r.max && (!st.best || r.score / r.max > st.best.score / st.best.max)) st.best = { score: r.score, max: r.max };
    }
    byPaper.set(r.paperId!, st);
  }
  return byPaper;
}
