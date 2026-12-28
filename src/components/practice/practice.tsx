"use client";

import { ArrowLeft, ArrowRight, List, RotateCcw, Square } from "lucide-react";
import { useCallback, useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { OptionButton, type OptionState } from "@/components/practice/option-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { checkPracticeAnswer } from "@/lib/actions/practice";
import type { ClientQuestion } from "@/lib/practice";
import { cn } from "@/lib/utils";

type Opt = "a" | "b" | "c" | "d";
type Answer = {
  selected: Opt;
  result?: { correct: Opt; isCorrect: boolean; explanation: React.ReactNode };
};
type Mode = "single" | "list";

function optionState(answer: Answer | undefined, key: Opt): OptionState {
  if (!answer) return "idle";
  if (!answer.result) return answer.selected === key ? "selected" : "dimmed";
  if (key === answer.result.correct) return "correct";
  if (key === answer.selected) return "wrong";
  return "dimmed";
}

export function useAnswers() {
  const [answers, setAnswers] = useState<Record<string, Answer>>({});
  const [, startTransition] = useTransition();

  const choose = useCallback(
    (questionId: string, selected: Opt) => {
      if (answers[questionId]) return; // one attempt per question until reset
      setAnswers((a) => ({ ...a, [questionId]: { selected } }));
      startTransition(async () => {
        const res = await checkPracticeAnswer({ questionId, selected });
        if (!res.ok) {
          toast.error(res.error);
          setAnswers((a) => {
            const { [questionId]: _removed, ...rest } = a;
            return rest;
          });
          return;
        }
        setAnswers((a) => ({
          ...a,
          [questionId]: {
            selected,
            result: { correct: res.correct, isCorrect: res.isCorrect, explanation: res.explanation },
          },
        }));
      });
    },
    [answers],
  );

  return { answers, choose, reset: () => setAnswers({}) };
}

function SourceBadge({ q }: { q: ClientQuestion }) {
  if (q.source !== "pyq") return null;
  return <Badge variant="primary">PYQ{q.pyqYear ? ` ${q.pyqYear}` : ""}</Badge>;
}

function Feedback({ answer, quiet }: { answer: Answer | undefined; quiet?: boolean }) {
  if (!answer?.result) return null;
  const { isCorrect, correct, explanation } = answer.result;
  return (
    <div
      role="status"
      className={cn(
        "mt-4 animate-in rounded-xl p-4 duration-500 fade-in-0 slide-in-from-top-2 motion-reduce:animate-none",
        // Quiet: the options already carry the colour, so the explanation is left to be read.
        quiet
          ? "bg-muted/60"
          : isCorrect
            ? "border border-success/40 bg-success-soft/50"
            : "border border-danger/40 bg-danger-soft/50",
      )}
    >
      <p className={cn("font-semibold", isCorrect ? "text-success-soft-foreground" : "text-danger-soft-foreground")}>
        {isCorrect ? "Correct!" : `Not quite. The answer is ${correct.toUpperCase()}.`}
      </p>
      {explanation && <div className="mt-2 text-[0.9375rem]">{explanation}</div>}
    </div>
  );
}

export function QuestionBlock({
  q,
  index,
  total,
  answer,
  onChoose,
  large,
}: {
  q: ClientQuestion;
  index: number;
  total: number;
  answer: Answer | undefined;
  onChoose: (key: Opt) => void;
  /** Bigger question text, and no source badge: for a card that names the source itself. */
  large?: boolean;
}) {
  return (
    <fieldset>
      <legend className="sr-only">
        Question {index + 1} of {total}
      </legend>
      <div className="mb-4 flex items-start gap-3">
        <p
          className={cn(
            "flex-1 font-medium whitespace-pre-line",
            large ? "text-lg leading-snug text-pretty sm:mb-1 sm:text-[1.375rem]" : "text-[1.0625rem] leading-relaxed",
          )}
        >
          {q.text}
        </p>
        {!large && <SourceBadge q={q} />}
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-2.5">
        {q.options.map((o) => (
          <OptionButton
            key={o.key}
            letter={o.key}
            text={o.text}
            state={optionState(answer, o.key)}
            disabled={Boolean(answer)}
            onClick={() => onChoose(o.key)}
          />
        ))}
      </div>
      <Feedback answer={answer} quiet={large} />
    </fieldset>
  );
}

export function Practice({ questions }: { questions: ClientQuestion[] }) {
  const [mode, setMode] = useState<Mode>("single");
  const [index, setIndex] = useState(0);
  const { answers, choose, reset } = useAnswers();

  const total = questions.length;
  const answered = Object.values(answers).filter((a) => a.result).length;
  const correct = Object.values(answers).filter((a) => a.result?.isCorrect).length;
  const finished = answered === total && total > 0;
  const q = questions[index];

  // Keyboard: A–D or 1–4 to answer, ←/→ to move (single mode only).
  useEffect(() => {
    if (mode !== "single") return;
    function onKey(e: KeyboardEvent) {
      const target = e.target as HTMLElement;
      if (e.metaKey || e.ctrlKey || e.altKey || target.closest("input, textarea, [contenteditable]")) return;
      const k = e.key.toLowerCase();
      const map: Record<string, Opt> = { a: "a", b: "b", c: "c", d: "d", "1": "a", "2": "b", "3": "c", "4": "d" };
      if (map[k] && q) choose(q.id, map[k]);
      else if (e.key === "ArrowRight") setIndex((i) => Math.min(i + 1, total - 1));
      else if (e.key === "ArrowLeft") setIndex((i) => Math.max(i - 1, 0));
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mode, q, choose, total]);

  if (total === 0) {
    return (
      <div className="rounded-xl border border-dashed p-8 text-center text-muted-foreground">
        Practice questions for this topic are coming soon.
      </div>
    );
  }

  const restart = () => {
    reset();
    setIndex(0);
  };

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground" aria-live="polite">
          <span className="font-semibold text-foreground tabular-nums">{correct}</span> correct ·{" "}
          <span className="tabular-nums">{answered}</span>/{total} answered
        </p>
        <div className="inline-flex rounded-lg border bg-muted p-0.5" role="group" aria-label="Practice mode">
          {(
            [
              ["single", "One at a time", Square],
              ["list", "List", List],
            ] as const
          ).map(([m, label, Icon]) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              aria-pressed={mode === m}
              className={cn(
                "inline-flex h-9 items-center gap-1.5 rounded-md px-3 text-sm font-medium transition-colors",
                mode === m ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Icon className="size-3.5" aria-hidden="true" /> {label}
            </button>
          ))}
        </div>
      </div>

      {finished && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-primary-soft/60 p-4">
          <p className="font-medium text-primary-soft-foreground">
            You scored {correct} out of {total}. {correct === total ? "Perfect!" : "Review the explanations and try again."}
          </p>
          <Button variant="outline" size="sm" onClick={restart}>
            <RotateCcw /> Try again
          </Button>
        </div>
      )}

      {mode === "single" && q ? (
        <div data-keep-tab-bar className="rounded-2xl border bg-card">
          <div className="flex items-center justify-between gap-2 border-b px-4 py-3 sm:px-5">
            <span className="shrink-0 whitespace-nowrap text-sm font-medium">
              Question {index + 1} <span className="text-muted-foreground">of {total}</span>
            </span>
            {/* Progress dots shrink to fit, however many questions the topic has. */}
            <div className="flex min-w-0 flex-1 justify-end gap-1" aria-hidden="true">
              {questions.map((qq, i) => {
                const a = answers[qq.id];
                return (
                  <span
                    key={qq.id}
                    className={cn(
                      "h-1.5 min-w-0.5 max-w-6 flex-1 rounded-full",
                      a?.result ? (a.result.isCorrect ? "bg-success" : "bg-danger") : i === index ? "bg-primary" : "bg-muted",
                    )}
                  />
                );
              })}
            </div>
          </div>
          <div className="p-4 sm:p-5">
            <QuestionBlock
              key={q.id}
              q={q}
              index={index}
              total={total}
              answer={answers[q.id]}
              onChoose={(k) => choose(q.id, k)}
            />
          </div>
          {/* Sticky on phones so Next stays under the thumb, above the tab bar. */}
          <div className="sticky bottom-[calc(var(--mobile-nav-space)+0.5rem)] flex gap-3 rounded-b-2xl border-t bg-card/95 px-4 py-3 backdrop-blur sm:px-5 md:bottom-0">
            <Button
              variant="outline"
              onClick={() => setIndex((i) => Math.max(i - 1, 0))}
              disabled={index === 0}
              className="flex-1 sm:flex-none"
            >
              <ArrowLeft /> Previous
            </Button>
            <Button
              onClick={() => setIndex((i) => Math.min(i + 1, total - 1))}
              disabled={index === total - 1}
              variant={answers[q.id]?.result ? "primary" : "outline"}
              className="flex-1 sm:ml-auto sm:flex-none"
            >
              Next <ArrowRight />
            </Button>
          </div>
        </div>
      ) : (
        <ol className="space-y-4">
          {questions.map((qq, i) => (
            <li key={qq.id} className="rounded-2xl border bg-card p-4 sm:p-5">
              <p className="mb-2 text-sm font-medium text-muted-foreground">Question {i + 1}</p>
              <QuestionBlock
                q={qq}
                index={i}
                total={total}
                answer={answers[qq.id]}
                onChoose={(k) => choose(qq.id, k)}
              />
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
