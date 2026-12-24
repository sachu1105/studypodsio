import type { FeedbackKind } from "@/db/schema";

/** Shared by the letter form, the server action and the admin inbox. */
export const FEEDBACK_KINDS: Record<FeedbackKind, { label: string; prompt: string }> = {
  suggestion: { label: "A suggestion", prompt: "It would be great if StudyPods could…" },
  help: { label: "I need help", prompt: "Tell us what went wrong, or what you're looking for…" },
  love: { label: "Just love", prompt: "What do you like about StudyPods?" },
};
export const FEEDBACK_KIND_KEYS = Object.keys(FEEDBACK_KINDS) as [FeedbackKind, ...FeedbackKind[]];

export const FEEDBACK_MAX_LENGTH = 2000;
export const RATING_LABELS = ["Poor", "Could be better", "Good", "Very good", "Excellent"] as const;
