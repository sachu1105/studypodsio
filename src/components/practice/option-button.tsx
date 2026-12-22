import { Check, X } from "lucide-react";
import { cn } from "@/lib/utils";

export type OptionState = "idle" | "selected" | "correct" | "wrong" | "dimmed";

export function OptionButton({
  letter,
  text,
  state,
  disabled,
  onClick,
}: {
  letter: string;
  text: string;
  state: OptionState;
  disabled?: boolean;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={state === "selected" || undefined}
      className={cn(
        "flex min-h-14 w-full items-start gap-3 rounded-xl border px-3.5 py-3 text-left transition-colors",
        "disabled:cursor-default",
        state === "idle" && "bg-card hover:border-foreground/30 hover:bg-subtle",
        // Neutral ink, not the action colour: emerald would read as "correct" before the answer is checked.
        state === "selected" && "border-foreground bg-muted ring-1 ring-foreground",
        state === "correct" && "border-success bg-success-soft text-success-soft-foreground",
        state === "wrong" && "border-danger bg-danger-soft text-danger-soft-foreground",
        state === "dimmed" && "bg-card opacity-60",
      )}
    >
      <span
        className={cn(
          "flex size-7 shrink-0 items-center justify-center rounded-full border text-sm font-semibold uppercase",
          state === "selected" && "border-foreground bg-foreground text-background",
          state === "correct" && "border-success bg-success text-white dark:text-background",
          state === "wrong" && "border-danger bg-danger text-white dark:text-background",
        )}
        aria-hidden="true"
      >
        {state === "correct" ? <Check className="size-4" strokeWidth={3} /> : state === "wrong" ? <X className="size-4" strokeWidth={3} /> : letter}
      </span>
      <span className="flex-1 pt-0.5 leading-relaxed whitespace-pre-line">
        <span className="sr-only">Option {letter.toUpperCase()}: </span>
        {text}
        {state === "correct" && <span className="sr-only"> (correct answer)</span>}
        {state === "wrong" && <span className="sr-only"> (your answer, incorrect)</span>}
      </span>
    </button>
  );
}
