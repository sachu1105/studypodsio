"use client";

import Link from "next/link";
import { ArrowRight, Check, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { AiNote } from "@/components/legal/ai-note";
import { QuestionBlock, useAnswers } from "@/components/practice/practice";
import { Button } from "@/components/ui/button";
import type { FreeQuestion } from "@/lib/free-questions";
import { cn } from "@/lib/utils";

/** A few previous-paper questions anyone can answer, one at a time. Sign-in is offered only at the end. */
export function FreeQuestions({
  questions,
  examPath,
}: {
  questions: FreeQuestion[];
  examPath: string | null;
}) {
  const [index, setIndex] = useState(0);
  const { answers, choose } = useAnswers();
  const card = useRef<HTMLDivElement>(null);

  const total = questions.length;
  const finished = index >= total;
  const q = questions[index];
  const answered = q && answers[q.id]?.result;

  // The button just pressed is gone: bring the top of the card back into view and move focus there.
  const moved = useRef(false);
  useEffect(() => {
    if (!moved.current) return;
    const el = card.current;
    if (!el) return;
    el.focus({ preventScroll: true });
    if (el.getBoundingClientRect().top < 64) el.scrollIntoView({ block: "start" });
  }, [index]);

  // On phones the result opens below the options: bring it up, clear of the Next button and the tab bar.
  useEffect(() => {
    if (!answered) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    card.current
      ?.querySelector('[role="status"]')
      ?.scrollIntoView({ block: "nearest", behavior: calm ? "auto" : "smooth" });
  }, [answered]);

  return (
    <div
      ref={card}
      tabIndex={-1}
      role="group"
      aria-label="Free practice questions"
      data-keep-tab-bar
      className="scroll-mt-20 rounded-3xl border bg-card text-left outline-none [&_[role=status]]:scroll-mt-20 [&_[role=status]]:scroll-mb-[calc(var(--mobile-nav-space)+5.5rem)]"
    >
      <SmoothHeight>
        {q && !finished ? (
          <>
            <div className="px-4 pt-4 sm:px-7 sm:pt-6">
              <Dots questions={questions} answers={answers} index={index} />
              <p className="mt-3 flex items-baseline justify-between gap-4 text-sm">
                <span className="font-medium">
                  Question {index + 1} <span className="text-muted-foreground">of {total}</span>
                </span>
                {q.pyqYear && <span className="text-muted-foreground">Asked in {q.pyqYear}</span>}
              </p>
            </div>
            {/* Keyed, so each new question fades in. */}
            <div
              key={q.id}
              className={cn(
                "px-4 pt-3 pb-4 sm:px-7 sm:pt-4 sm:pb-6",
                index > 0 &&
                  "animate-in duration-500 fade-in-0 slide-in-from-right-4 motion-reduce:animate-none",
              )}
            >
              <QuestionBlock
                q={q}
                large
                index={index}
                total={total}
                answer={answers[q.id]}
                onChoose={(k) => choose(q.id, k)}
              />
              {answered && <AiNote about="answers" className="mt-3" />}
            </div>
            {answered && (
              // Sticky on phones so Next stays under the thumb, above the tab bar, however long the explanation is.
              <div className="sticky bottom-[calc(var(--mobile-nav-space)+0.5rem)] animate-in rounded-b-3xl border-t bg-card/95 px-4 py-3 backdrop-blur duration-500 fade-in-0 motion-reduce:animate-none sm:px-7 md:static md:border-t-0 md:pt-0 md:pb-7">
                <Button
                  size="lg"
                  className="w-full"
                  onClick={() => {
                    moved.current = true;
                    setIndex((i) => i + 1);
                  }}
                >
                  {index === total - 1 ? "See your score" : "Next question"} <ArrowRight />
                </Button>
              </div>
            )}
          </>
        ) : (
          <Score questions={questions} answers={answers} examPath={examPath} />
        )}
      </SmoothHeight>
    </div>
  );
}

/** Follows the height of its content smoothly, so an answer opening below the options doesn't make the card jump. */
function SmoothHeight({ children }: { children: React.ReactNode }) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const height = entry.borderBoxSize[0].blockSize;
      // 0 while the card is hidden: leave the height alone, so it doesn't open from nothing.
      if (height > 0) outer.current!.style.height = `${height}px`;
    });
    observer.observe(inner.current!);
    return () => observer.disconnect();
  }, []);
  return (
    // clip, not hidden: hidden would stop the Next button from sticking on phones.
    <div
      ref={outer}
      className="overflow-clip rounded-[inherit] transition-[height] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
    >
      <div ref={inner}>{children}</div>
    </div>
  );
}

type Answers = ReturnType<typeof useAnswers>["answers"];

function Dots({
  questions,
  answers,
  index,
}: {
  questions: FreeQuestion[];
  answers: Answers;
  index: number;
}) {
  return (
    <span className="flex gap-1.5" aria-hidden="true">
      {questions.map((q, i) => {
        const result = answers[q.id]?.result;
        return (
          <span
            key={q.id}
            className={cn(
              "h-1.5 flex-1 rounded-full transition-colors duration-500",
              result
                ? result.isCorrect
                  ? "bg-success"
                  : "bg-danger"
                : i === index
                  ? "bg-primary"
                  : "bg-muted",
            )}
          />
        );
      })}
    </span>
  );
}

/** The visitor's own result: a ring with one arc per question, the topic behind each answer, and where to go next. */
function Score({
  questions,
  answers,
  examPath,
}: {
  questions: FreeQuestion[];
  answers: Answers;
  examPath: string | null;
}) {
  const total = questions.length;
  const marks = questions.map((q) => Boolean(answers[q.id]?.result?.isCorrect));
  const correct = marks.filter(Boolean).length;
  // The most useful next topic: the first one they got wrong.
  const next = questions[Math.max(0, marks.indexOf(false))].topic;
  const nextHref = examPath ? `${examPath}/${next.slug}` : "/pyq";

  return (
    <div className="animate-in duration-500 fade-in-0 motion-reduce:animate-none">
      <div className="flex items-center gap-5 bg-[radial-gradient(120%_140%_at_0%_0%,var(--primary-soft),transparent_65%)] px-5 pt-6 pb-5 sm:gap-7 sm:px-7 sm:pt-7">
        <div className="relative size-28 shrink-0 sm:size-32">
          <ScoreRing marks={marks} />
          <p className="absolute inset-0 grid place-items-center font-display text-3xl font-semibold tracking-[-0.03em] tabular-nums sm:text-4xl">
            {correct}/{total}
          </p>
        </div>
        <p className="font-display text-2xl leading-tight font-semibold tracking-[-0.02em] text-balance sm:text-[1.75rem]">
          {correct === total
            ? "Perfect. You're off to a strong start."
            : correct === 0
              ? "Everyone starts somewhere. Now you know where."
              : "Good start. Now you know what to work on."}
        </p>
      </div>

      <ul className="border-t px-5 py-2 sm:px-7" aria-label="Your answers by topic">
        {questions.map((q, i) => (
          <li key={q.id} className="flex min-h-10 items-center gap-3">
            <span
              className={cn(
                "grid size-6 shrink-0 place-items-center rounded-full",
                marks[i]
                  ? "bg-success-soft text-success-soft-foreground"
                  : "bg-danger-soft text-danger-soft-foreground",
              )}
            >
              {marks[i] ? (
                <Check className="size-3.5" strokeWidth={3} aria-hidden="true" />
              ) : (
                <X className="size-3.5" strokeWidth={3} aria-hidden="true" />
              )}
              <span className="sr-only">{marks[i] ? "Correct:" : "Wrong:"}</span>
            </span>
            <span className={cn("min-w-0 truncate", !marks[i] && "font-medium")}>
              {q.topic.title}
            </span>
          </li>
        ))}
      </ul>

      <div className="border-t bg-subtle px-5 pt-4 pb-5 sm:px-7 sm:pb-7">
        <p className="text-pretty text-muted-foreground">
          {examPath ? (
            <>
              {correct === total ? "Next topic: " : "Work on this next: "}
              <span className="font-semibold text-foreground">{next.title}</span>
            </>
          ) : (
            "Attempt the previous year papers and keep your scores."
          )}
        </p>
        <Button asChild size="lg" className="mt-3 w-full">
          <Link href={`/login?next=${encodeURIComponent(nextHref)}`}>
            Sign in free to continue <ArrowRight />
          </Link>
        </Button>
      </div>
    </div>
  );
}

/** One arc per question, clockwise from the top, drawn in one after another. Wrong ones stay grey: this is a welcome, not a telling-off. */
function ScoreRing({ marks }: { marks: boolean[] }) {
  const step = 360 / marks.length;
  const gap = 18; // degrees, part of it taken up by the round ends
  const point = (deg: number) => {
    const rad = ((deg - 90) * Math.PI) / 180;
    return `${(50 + 44 * Math.cos(rad)).toFixed(2)} ${(50 + 44 * Math.sin(rad)).toFixed(2)}`;
  };
  return (
    <svg viewBox="0 0 100 100" className="size-full" fill="none" aria-hidden="true">
      {marks.map((ok, i) => (
        <path
          key={i}
          d={`M ${point(i * step + gap / 2)} A 44 44 0 ${step - gap > 180 ? 1 : 0} 1 ${point((i + 1) * step - gap / 2)}`}
          pathLength={100}
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray="100"
          style={{ animationDelay: `${150 + i * 140}ms` }}
          className={cn(
            "animate-draw motion-reduce:animate-none",
            ok ? "stroke-success" : "stroke-foreground/15",
          )}
        />
      ))}
    </svg>
  );
}
