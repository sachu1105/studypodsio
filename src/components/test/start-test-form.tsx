"use client";

import { ArrowRight, LoaderCircle } from "lucide-react";
import { useId, useState } from "react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";
import type { AnswerReveal } from "@/db/schema";
import { startTest } from "@/lib/actions/tests";
import { cn } from "@/lib/utils";

function Submit({ resume, disabled }: { resume: boolean; disabled: boolean }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" size="lg" className="w-full" disabled={disabled || pending}>
      {pending && <LoaderCircle className="animate-spin" />}
      {resume ? "Resume test" : "Start test"} {!pending && <ArrowRight />}
    </Button>
  );
}

const MODES = [
  { value: "exam", label: "Exam mode", hint: "Timed. Answers and explanations after you submit." },
  { value: "practice", label: "Practice mode", hint: "Untimed. See the answer and explanation after each question." },
] as const;

/** Mode choice (when the test allows both) + "I have read the instructions" + Start. */
export function StartTestForm({
  testId,
  resume,
  answerReveal,
  negativeMark,
}: {
  testId: string;
  resume: boolean;
  answerReveal: AnswerReveal;
  negativeMark: number;
}) {
  const [mode, setMode] = useState<"exam" | "practice">(answerReveal === "per_question" ? "practice" : "exam");
  const [agreed, setAgreed] = useState(resume);
  const id = useId();
  return (
    <form action={startTest} className="mt-5 space-y-4">
      <input type="hidden" name="testId" value={testId} />
      {!resume && answerReveal === "user_choice" && (
        <fieldset>
          <legend className="text-sm font-medium">How do you want to take it?</legend>
          <div className="mt-2 space-y-2">
            {MODES.map((m) => (
              <label
                key={m.value}
                className={cn(
                  "flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition-colors",
                  mode === m.value ? "border-foreground bg-muted" : "hover:bg-subtle",
                )}
              >
                <input
                  type="radio"
                  name="mode"
                  value={m.value}
                  checked={mode === m.value}
                  onChange={() => setMode(m.value)}
                  className="mt-0.5 size-4 accent-[var(--primary)]"
                />
                <span>
                  <span className="block text-sm font-medium">{m.label}</span>
                  <span className="block text-sm text-muted-foreground">{m.hint}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      )}
      {!resume && answerReveal !== "user_choice" && (
        <p className="text-sm text-muted-foreground">
          {answerReveal === "per_question"
            ? "Practice mode: each answer and its explanation appear as you go."
            : `Exam mode: answers after you submit${negativeMark > 0 ? `; −${negativeMark} for each wrong answer` : ""}.`}
        </p>
      )}
      {!resume && (
        <label htmlFor={`${id}-agree`} className="flex cursor-pointer items-start gap-3 text-sm">
          <input
            id={`${id}-agree`}
            type="checkbox"
            name="agree"
            required
            checked={agreed}
            onChange={(e) => setAgreed(e.target.checked)}
            className="mt-0.5 size-5 shrink-0 rounded accent-[var(--primary)]"
          />
          <span>I have read the instructions</span>
        </label>
      )}
      <Submit resume={resume} disabled={!agreed} />
    </form>
  );
}
