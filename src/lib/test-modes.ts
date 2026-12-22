import type { AnswerReveal, AttemptMode } from "@/db/schema";

/** Practice attempts are untimed; they stay open this long (then submit themselves). */
export const PRACTICE_WINDOW_MINUTES = 7 * 24 * 60;

/** The mode an attempt runs in: fixed by the test, or the student's pick when the test allows both. */
export function modeFor(reveal: AnswerReveal, picked: FormDataEntryValue | string | null | undefined): AttemptMode {
  if (reveal === "after_submit") return "exam";
  if (reveal === "per_question") return "practice";
  return picked === "practice" ? "practice" : "exam";
}

export const REPORT_REASONS = {
  wrong_answer: "The marked answer is wrong",
  typo: "Typo or formatting problem",
  unclear: "Question or options unclear",
  outdated: "Outdated (facts have changed)",
  other: "Something else",
} as const;
export const REPORT_REASON_KEYS = Object.keys(REPORT_REASONS) as [keyof typeof REPORT_REASONS, ...(keyof typeof REPORT_REASONS)[]];
