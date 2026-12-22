"use server";

import { and, eq, inArray, sql } from "drizzle-orm";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getDb, schema as s } from "@/db";
import { MarkdownContent } from "@/components/content/markdown";
import { audit, q } from "@/lib/audit";
import { getUser } from "@/lib/auth";
import {
  buildLayout,
  finaliseExpiredAttempts,
  getTestForUser,
  scoreAndSubmitAttempt,
  SUBMIT_GRACE_MS,
  testQuestionRows,
} from "@/lib/tests";
import { modeFor, PRACTICE_WINDOW_MINUTES, REPORT_REASON_KEYS } from "@/lib/test-modes";

const uuid = z.uuid();

export async function startTest(formData: FormData) {
  const testId = uuid.safeParse(formData.get("testId"));
  if (!testId.success) redirect("/pyq");

  const user = await getUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/tests/${testId.data}`)}`);

  await finaliseExpiredAttempts(user.id);

  const test = await getTestForUser(user.id, testId.data);
  // Only previous year papers can be started as full tests.
  if (!test || !test.pyqPaperId || test.questionCount === 0) redirect("/pyq");
  if (!test.hasAccess) redirect(`/tests/${test.id}`);

  if (!test.openAttemptId) {
    const mode = modeFor(test.answerReveal, formData.get("mode"));
    const db = getDb();
    const [flags] = await db
      .select({ shuffleQuestions: s.tests.shuffleQuestions, shuffleOptions: s.tests.shuffleOptions })
      .from(s.tests)
      .where(eq(s.tests.id, test.id));
    const layout = buildLayout({ sectioned: test.sectioned, ...flags }, await testQuestionRows(test.id, test.sectioned, db));
    // Practice is untimed (the attempt stays open for a while); exam mode has a hard deadline.
    const minutes = mode === "practice" ? PRACTICE_WINDOW_MINUTES : test.durationMinutes;
    // The partial unique index (one open attempt per user per test) makes double-clicks safe.
    const [started] = await db
      .insert(s.attempts)
      .values({
        userId: user.id,
        testId: test.id,
        mode,
        layout,
        expiresAt: sql`now() + make_interval(mins => ${minutes})`,
      })
      .onConflictDoNothing()
      .returning({ id: s.attempts.id });
    if (started) {
      await audit({
        action: "student.test.start",
        target: { type: "attempt", id: started.id },
        summary: `Started ${q(test.title)} (${mode} mode)`,
        meta: { testId: test.id, mode, questions: test.questionCount },
      });
    }
  }

  redirect(`/tests/${test.id}/attempt`);
}

const answerSchema = z.object({
  questionId: z.uuid(),
  selected: z.enum(["a", "b", "c", "d"]).nullable(),
  marked: z.boolean(),
  /** Seconds spent on the question since the last save (added to the total). */
  seconds: z.number().int().min(0).max(3600).default(0),
});
const saveSchema = z.object({
  attemptId: z.uuid(),
  answers: z.array(answerSchema).min(1).max(300),
});

type SaveResult = { ok: true } | { ok: false; reason: "expired" | "submitted" | "invalid" | "auth" | "error" };

async function saveAnswersInternal(userId: string, attemptId: string, answers: z.infer<typeof answerSchema>[]) {
  const db = getDb();
  const [attempt] = await db
    .select({
      testId: s.attempts.testId,
      submittedAt: s.attempts.submittedAt,
      open: sql<boolean>`${s.attempts.expiresAt} + make_interval(secs => ${SUBMIT_GRACE_MS / 1000}) > now()`,
    })
    .from(s.attempts)
    .where(and(eq(s.attempts.id, attemptId), eq(s.attempts.userId, userId)));

  if (!attempt) return { ok: false, reason: "invalid" } as const;
  if (attempt.submittedAt) return { ok: false, reason: "submitted" } as const;
  if (!attempt.open) return { ok: false, reason: "expired" } as const;

  const ids = [...new Set(answers.map((a) => a.questionId))];
  const valid = await db
    .select({ id: s.testQuestions.questionId })
    .from(s.testQuestions)
    .where(and(eq(s.testQuestions.testId, attempt.testId), inArray(s.testQuestions.questionId, ids)));
  if (valid.length !== ids.length) return { ok: false, reason: "invalid" } as const;

  // Last write per question wins within one batch; time adds up.
  const latest = new Map<string, z.infer<typeof answerSchema>>();
  for (const a of answers) {
    const prev = latest.get(a.questionId);
    latest.set(a.questionId, { ...a, seconds: Math.min(3600, (prev?.seconds ?? 0) + a.seconds) });
  }
  await db
    .insert(s.attemptAnswers)
    .values(
      [...latest.values()].map((a) => ({
        attemptId,
        questionId: a.questionId,
        selectedOption: a.selected,
        isMarkedForReview: a.marked,
        timeSpentSeconds: a.seconds,
      })),
    )
    .onConflictDoUpdate({
      target: [s.attemptAnswers.attemptId, s.attemptAnswers.questionId],
      set: {
        // A checked practice answer is locked.
        selectedOption: sql`case when ${s.attemptAnswers.revealedAt} is null then excluded.selected_option else ${s.attemptAnswers.selectedOption} end`,
        isMarkedForReview: sql`excluded.is_marked_for_review`,
        timeSpentSeconds: sql`least(${s.attemptAnswers.timeSpentSeconds} + excluded.time_spent_seconds, 86400)`,
        updatedAt: sql`now()`,
      },
    });
  return { ok: true } as const;
}

/** Autosave (debounced on the client). Never accepts answers after the deadline + grace. */
export async function saveAnswers(input: unknown): Promise<SaveResult> {
  const parsed = saveSchema.safeParse(input);
  if (!parsed.success) return { ok: false, reason: "invalid" };
  const user = await getUser();
  if (!user) return { ok: false, reason: "auth" };
  try {
    return await saveAnswersInternal(user.id, parsed.data.attemptId, parsed.data.answers);
  } catch (err) {
    console.error("saveAnswers failed", err);
    return { ok: false, reason: "error" };
  }
}

const submitSchema = z.object({
  attemptId: z.uuid(),
  answers: z.array(answerSchema).max(300).default([]),
});

/** Saves any last unsaved answers, scores on the server and returns the results URL. */
export async function submitAttempt(
  input: unknown,
): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  const parsed = submitSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid request." };
  const user = await getUser();
  if (!user) return { ok: false, error: "Your session has expired. Please sign in again." };

  try {
    if (parsed.data.answers.length) {
      // If time is up these are rejected, which is correct: the saved state is what counts.
      await saveAnswersInternal(user.id, parsed.data.attemptId, parsed.data.answers);
    }
    const attempt = await scoreAndSubmitAttempt(parsed.data.attemptId, user.id);
    if (!attempt) return { ok: false, error: "Attempt not found." };
    await audit({
      action: "student.test.submit",
      target: { type: "attempt", id: attempt.id },
      summary: `Submitted a test: ${attempt.score ?? 0} / ${attempt.maxScore ?? 0}`,
      meta: { testId: attempt.testId, mode: attempt.mode, score: attempt.score, maxScore: attempt.maxScore, correct: attempt.correct, wrong: attempt.wrong, unanswered: attempt.unanswered },
    });
    return { ok: true, url: `/results/${attempt.id}` };
  } catch (err) {
    console.error("submitAttempt failed", err);
    return { ok: false, error: "Couldn't submit right now. Your answers are saved. Please try again." };
  }
}

// ── Practice mode: check one answer ──────────────────────────────
const revealSchema = z.object({ attemptId: z.uuid(), questionId: z.uuid(), selected: z.enum(["a", "b", "c", "d"]) });

/**
 * Practice mode: locks the answer and returns whether it was right, with the explanation rendered on the
 * server. Only for the user's own open practice attempt, and only for a question in that test.
 */
export async function checkAttemptAnswer(input: unknown) {
  const parsed = revealSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "Invalid answer." };
  const user = await getUser();
  if (!user) return { ok: false as const, error: "Your session has expired. Please sign in again." };
  const { attemptId, questionId, selected } = parsed.data;
  const db = getDb();
  const [attempt] = await db
    .select({ testId: s.attempts.testId, mode: s.attempts.mode, submittedAt: s.attempts.submittedAt })
    .from(s.attempts)
    .where(and(eq(s.attempts.id, attemptId), eq(s.attempts.userId, user.id)));
  if (!attempt || attempt.mode !== "practice" || attempt.submittedAt) return { ok: false as const, error: "This attempt is closed." };
  const [q] = await db
    .select({ correct: s.questions.correctOption, explanation: s.questions.explanationMd })
    .from(s.testQuestions)
    .innerJoin(s.questions, eq(s.questions.id, s.testQuestions.questionId))
    .where(and(eq(s.testQuestions.testId, attempt.testId), eq(s.testQuestions.questionId, questionId)));
  if (!q) return { ok: false as const, error: "Question not found." };

  // First check wins: a second call returns the locked answer.
  const [row] = await db
    .insert(s.attemptAnswers)
    .values({ attemptId, questionId, selectedOption: selected, revealedAt: new Date() })
    .onConflictDoUpdate({
      target: [s.attemptAnswers.attemptId, s.attemptAnswers.questionId],
      set: {
        selectedOption: sql`case when ${s.attemptAnswers.revealedAt} is null then excluded.selected_option else ${s.attemptAnswers.selectedOption} end`,
        revealedAt: sql`coalesce(${s.attemptAnswers.revealedAt}, now())`,
        updatedAt: sql`now()`,
      },
    })
    .returning({ selected: s.attemptAnswers.selectedOption });
  return {
    ok: true as const,
    selected: row.selected ?? selected,
    correct: q.correct,
    explanation: q.explanation.trim() ? <MarkdownContent>{q.explanation}</MarkdownContent> : null,
  };
}

// ── Report an error in a question ────────────────────────────────
const reportSchema = z.object({
  questionId: z.uuid(),
  attemptId: z.uuid().nullish(),
  reason: z.enum(REPORT_REASON_KEYS),
  message: z.string().trim().max(1000).default(""),
});

export async function reportQuestion(input: unknown): Promise<{ ok: boolean; message: string }> {
  const parsed = reportSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Choose what is wrong." };
  const user = await getUser();
  if (!user) return { ok: false, message: "Please sign in to report a question." };
  const db = getDb();
  const [{ n }] = await db
    .select({ n: sql<number>`count(*)`.mapWith(Number) })
    .from(s.questionReports)
    .where(and(eq(s.questionReports.userId, user.id), sql`${s.questionReports.createdAt} > now() - interval '1 day'`));
  if (n >= 30) return { ok: false, message: "Thanks! You've sent a lot of reports today; we'll go through them first." };
  const { attemptId, ...rest } = parsed.data;
  if (attemptId) {
    const [mine] = await db.select({ id: s.attempts.id }).from(s.attempts).where(and(eq(s.attempts.id, attemptId), eq(s.attempts.userId, user.id)));
    if (!mine) return { ok: false, message: "Invalid request." };
  }
  const [report] = await db
    .insert(s.questionReports)
    .values({ ...rest, attemptId: attemptId ?? null, userId: user.id })
    .returning({ id: s.questionReports.id });
  await audit({
    action: "student.question.report",
    target: { type: "question", id: rest.questionId },
    summary: `Reported a question: ${rest.reason}`,
    meta: { reportId: report.id, reason: rest.reason, message: rest.message, attemptId },
  });
  return { ok: true, message: "Thanks, we'll check this question." };
}
