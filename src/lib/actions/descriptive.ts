"use server";

import { and, eq, inArray, isNotNull, isNull, sql } from "drizzle-orm";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getDb, schema as s } from "@/db";
import { audit } from "@/lib/audit";
import { getUser } from "@/lib/auth";
import { canWrite, getDescriptiveQuestion, getPaperTest } from "@/lib/descriptive";
import { canSeePaperAnswers, getPyqPaper } from "@/lib/pyq";
import { finaliseExpiredAttempts, scoreAndSubmitAttempt, SUBMIT_GRACE_MS } from "@/lib/tests";
import { countWords } from "@/lib/utils";

/*
 * Written answers. Standalone practice keeps one open draft per question (autosaved), submitted once the
 * student is done; a timed paper keeps one box per question inside an attempt. The model answer and rubric
 * are only ever sent after submit, by the review pages.
 */

const MAX_CHARS = 30_000;
const text = z.string().max(MAX_CHARS, "That answer is too long.");
const seconds = z.coerce.number().int().min(0).max(3600).default(0);
const draftSchema = z.object({ questionId: z.uuid(), text, seconds });

type SaveResult = { ok: true; savedAt: string } | { ok: false; reason: "auth" | "invalid" | "locked" | "error"; error?: string };

async function writableQuestion(userId: string, questionId: string) {
  const q = await getDescriptiveQuestion(questionId);
  if (!q) return null;
  return (await canWrite(q, userId)) ? q : null;
}

const draftTarget = {
  target: [s.descriptiveAttempts.userId, s.descriptiveAttempts.descriptiveQuestionId],
  targetWhere: sql`${s.descriptiveAttempts.submittedAt} is null and ${s.descriptiveAttempts.testAttemptId} is null`,
};

/** Autosave of a standalone answer. Time is added to the draft's running total. */
export async function saveDescriptiveDraft(input: unknown): Promise<SaveResult> {
  const user = await getUser();
  if (!user) return { ok: false, reason: "auth" };
  const v = draftSchema.safeParse(input);
  if (!v.success) return { ok: false, reason: "invalid", error: v.error.issues[0]?.message };
  if (!(await writableQuestion(user.id, v.data.questionId))) return { ok: false, reason: "locked" };

  const words = countWords(v.data.text);
  const [row] = await getDb()
    .insert(s.descriptiveAttempts)
    .values({
      userId: user.id,
      descriptiveQuestionId: v.data.questionId,
      answerText: v.data.text,
      wordCount: words,
      timeSpentSeconds: v.data.seconds,
    })
    .onConflictDoUpdate({
      ...draftTarget,
      set: {
        answerText: v.data.text,
        wordCount: words,
        timeSpentSeconds: sql`least(${s.descriptiveAttempts.timeSpentSeconds} + ${v.data.seconds}, 86400)`,
        updatedAt: sql`now()`,
      },
    })
    .returning({ updatedAt: s.descriptiveAttempts.updatedAt });
  return { ok: true, savedAt: row.updatedAt.toISOString() };
}

/** Submit a standalone answer; the client then opens the review page. */
export async function submitDescriptiveAnswer(
  input: unknown,
): Promise<{ ok: true; answerId: string } | { ok: false; error: string; reason?: "auth" }> {
  const user = await getUser();
  if (!user) return { ok: false, reason: "auth", error: "Please sign in again. Your answer is kept on this device." };
  const v = draftSchema.safeParse(input);
  if (!v.success) return { ok: false, error: v.error.issues[0]?.message ?? "Something is wrong with that answer." };
  if (!(await writableQuestion(user.id, v.data.questionId))) return { ok: false, error: "This question isn't available." };
  const words = countWords(v.data.text);
  if (words === 0) return { ok: false, error: "Write your answer first." };

  const [row] = await getDb()
    .insert(s.descriptiveAttempts)
    .values({
      userId: user.id,
      descriptiveQuestionId: v.data.questionId,
      answerText: v.data.text,
      wordCount: words,
      timeSpentSeconds: v.data.seconds,
      submittedAt: sql`now()`,
    })
    .onConflictDoUpdate({
      ...draftTarget,
      set: {
        answerText: v.data.text,
        wordCount: words,
        timeSpentSeconds: sql`least(${s.descriptiveAttempts.timeSpentSeconds} + ${v.data.seconds}, 86400)`,
        submittedAt: sql`now()`,
        updatedAt: sql`now()`,
      },
    })
    .returning({ id: s.descriptiveAttempts.id });
  await audit({
    action: "student.descriptive.submit",
    target: { type: "descriptive_answer", id: row.id },
    summary: `Submitted a written answer (${words} words)`,
    meta: { questionId: v.data.questionId, words },
  });
  return { ok: true, answerId: row.id };
}

/** Self-evaluation against the rubric: the ticked points' marks are the self-score. */
export async function saveSelfScore(input: unknown): Promise<{ ok: true; selfScore: number } | { ok: false; error: string }> {
  const user = await getUser();
  if (!user) return { ok: false, error: "Please sign in again." };
  const v = z.object({ answerId: z.uuid(), checks: z.array(z.number().int().min(0).max(50)).max(50) }).safeParse(input);
  if (!v.success) return { ok: false, error: "Invalid score." };

  const result = await selfScoreTx(user.id, v.data.answerId, v.data.checks);
  if (result.ok) {
    await audit({
      action: "student.descriptive.self_score",
      target: { type: "descriptive_answer", id: v.data.answerId },
      summary: `Self-scored a written answer: ${result.selfScore}`,
      meta: { selfScore: result.selfScore, points: v.data.checks.length },
    });
  }
  return result;
}

async function selfScoreTx(userId: string, answerId: string, rawChecks: number[]) {
  const db = getDb();
  return db.transaction(async (tx) => {
    const [row] = await tx
      .select({
        id: s.descriptiveAttempts.id,
        submittedAt: s.descriptiveAttempts.submittedAt,
        testAttemptId: s.descriptiveAttempts.testAttemptId,
        rubric: s.descriptiveQuestions.rubric,
        marks: s.descriptiveQuestions.marks,
      })
      .from(s.descriptiveAttempts)
      .innerJoin(s.descriptiveQuestions, eq(s.descriptiveQuestions.id, s.descriptiveAttempts.descriptiveQuestionId))
      .where(and(eq(s.descriptiveAttempts.id, answerId), eq(s.descriptiveAttempts.userId, userId)));
    if (!row?.submittedAt) return { ok: false as const, error: "Submit the answer before scoring it." };

    const checks = [...new Set(rawChecks)].filter((i) => i < row.rubric.length).sort((a, b) => a - b);
    const total = checks.reduce((a, i) => a + Number(row.rubric[i].marks), 0);
    const selfScore = Math.min(Math.round(total * 100) / 100, row.marks);
    await tx
      .update(s.descriptiveAttempts)
      .set({ rubricChecks: checks, selfScore, updatedAt: sql`now()` })
      .where(eq(s.descriptiveAttempts.id, row.id));

    // In a paper, the attempt's score is the sum of the boxes scored so far.
    if (row.testAttemptId) {
      const [{ sum }] = await tx
        .select({ sum: sql<number | null>`sum(${s.descriptiveAttempts.selfScore})`.mapWith((x) => (x == null ? null : Number(x))) })
        .from(s.descriptiveAttempts)
        .where(and(eq(s.descriptiveAttempts.testAttemptId, row.testAttemptId), isNotNull(s.descriptiveAttempts.selfScore)));
      await tx.update(s.attempts).set({ score: sum }).where(eq(s.attempts.id, row.testAttemptId));
    }
    return { ok: true as const, selfScore };
  });
}

// ── Timed descriptive paper ──────────────────────────────────────────────────

export async function startDescriptivePaper(formData: FormData) {
  const paperId = z.uuid().safeParse(formData.get("paperId"));
  if (!paperId.success) redirect("/pyq");
  const back = `/descriptive/paper/${paperId.data}`;
  const user = await getUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(back)}`);
  await finaliseExpiredAttempts(user.id);

  const paper = await getPyqPaper(paperId.data);
  if (!paper || paper.type !== "descriptive" || !paper.descriptive.length) redirect("/pyq");
  if (!(await canSeePaperAnswers(paper, user.id))) redirect(back);
  const run = await getPaperTest(paper.id, user.id);
  if (!run?.test.isPublished) redirect(back);

  if (!run.open) {
    const [started] = await getDb()
      .insert(s.attempts)
      .values({
        userId: user.id,
        testId: run.test.id,
        mode: "exam",
        expiresAt: sql`now() + make_interval(mins => ${run.test.durationMinutes})`,
      })
      .onConflictDoNothing()
      .returning({ id: s.attempts.id });
    if (started) {
      await audit({
        action: "student.paper.start",
        target: { type: "attempt", id: started.id },
        summary: `Started the ${paper.year} descriptive paper`,
        meta: { paperId: paper.id, testId: run.test.id, minutes: run.test.durationMinutes },
      });
    }
  }
  redirect(`${back}/attempt`);
}

const boxesSchema = z.object({
  attemptId: z.uuid(),
  answers: z.array(z.object({ questionId: z.uuid(), text, seconds })).max(50),
});

type PaperSaveResult = { ok: true; savedAt: string } | { ok: false; reason: "auth" | "invalid" | "expired" | "submitted" | "error"; error?: string };

async function saveBoxes(userId: string, input: z.infer<typeof boxesSchema>, allowGrace: boolean): Promise<PaperSaveResult> {
  const db = getDb();
  const [att] = await db
    .select({
      id: s.attempts.id,
      submittedAt: s.attempts.submittedAt,
      expiresAt: s.attempts.expiresAt,
      paperId: s.tests.pyqPaperId,
    })
    .from(s.attempts)
    .innerJoin(s.tests, eq(s.tests.id, s.attempts.testId))
    .where(and(eq(s.attempts.id, input.attemptId), eq(s.attempts.userId, userId)));
  if (!att?.paperId) return { ok: false, reason: "invalid" };
  if (att.submittedAt) return { ok: false, reason: "submitted" };
  const deadline = att.expiresAt.getTime() + (allowGrace ? SUBMIT_GRACE_MS : 0);
  if (Date.now() > deadline) return { ok: false, reason: "expired" };
  if (!input.answers.length) return { ok: true, savedAt: new Date().toISOString() };

  const valid = await db
    .select({ id: s.descriptiveQuestions.id })
    .from(s.descriptiveQuestions)
    .where(
      and(
        eq(s.descriptiveQuestions.pyqPaperId, att.paperId),
        inArray(
          s.descriptiveQuestions.id,
          input.answers.map((a) => a.questionId),
        ),
      ),
    );
  const ok = new Set(valid.map((r) => r.id));
  const rows = input.answers.filter((a) => ok.has(a.questionId));
  if (!rows.length) return { ok: false, reason: "invalid" };

  await db
    .insert(s.descriptiveAttempts)
    .values(
      rows.map((a) => ({
        userId,
        descriptiveQuestionId: a.questionId,
        testAttemptId: att.id,
        answerText: a.text,
        wordCount: countWords(a.text),
        timeSpentSeconds: a.seconds,
      })),
    )
    .onConflictDoUpdate({
      target: [s.descriptiveAttempts.testAttemptId, s.descriptiveAttempts.descriptiveQuestionId],
      targetWhere: sql`${s.descriptiveAttempts.testAttemptId} is not null`,
      set: {
        answerText: sql`excluded.answer_text`,
        wordCount: sql`excluded.word_count`,
        timeSpentSeconds: sql`least(${s.descriptiveAttempts.timeSpentSeconds} + excluded.time_spent_seconds, 86400)`,
        updatedAt: sql`now()`,
      },
      setWhere: isNull(s.descriptiveAttempts.submittedAt),
    });
  return { ok: true, savedAt: new Date().toISOString() };
}

export async function saveDescriptivePaper(input: unknown): Promise<PaperSaveResult> {
  const user = await getUser();
  if (!user) return { ok: false, reason: "auth" };
  const v = boxesSchema.safeParse(input);
  if (!v.success) return { ok: false, reason: "invalid", error: v.error.issues[0]?.message };
  return saveBoxes(user.id, v.data, false);
}

export async function submitDescriptivePaper(input: unknown): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  const user = await getUser();
  if (!user) return { ok: false, error: "Please sign in again. Your answers are kept on this device." };
  const v = boxesSchema.safeParse(input);
  if (!v.success) return { ok: false, error: v.error.issues[0]?.message ?? "Couldn't read your answers." };
  const saved = await saveBoxes(user.id, v.data, true);
  // Too late to save the last edits: the boxes saved before the deadline still count.
  if (!saved.ok && saved.reason !== "expired" && saved.reason !== "submitted") {
    return { ok: false, error: saved.error ?? "Couldn't save your answers. Try again." };
  }
  const done = await scoreAndSubmitAttempt(v.data.attemptId, user.id);
  if (!done) return { ok: false, error: "That attempt wasn't found." };
  await audit({
    action: "student.paper.submit",
    target: { type: "attempt", id: done.id },
    summary: "Submitted a descriptive paper",
    meta: { testId: done.testId, lateSave: !saved.ok ? saved.reason : undefined },
  });
  return { ok: true, url: `/descriptive/results/${done.id}` };
}
