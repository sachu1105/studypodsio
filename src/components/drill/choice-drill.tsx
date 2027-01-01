"use client";

import Link from "next/link";
import { ArrowRight, RotateCcw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const ROUND = 10;
const readIt = "font-medium whitespace-nowrap text-primary underline underline-offset-4";

export type DrillQuestion = {
  /** Also the right option's id. */
  id: string;
  clue: string;
  options: { id: string; label: string }[];
  /** Shown after answering: the right name or title, and how to remember it. */
  title: string;
  tip?: string;
  href: string;
};

export const shuffle = <T,>(list: T[]) => {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

function readMissed(key: string): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
    return Array.isArray(saved) ? saved.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}
function saveMissed(key: string, ids: string[]) {
  try {
    localStorage.setItem(key, JSON.stringify(ids));
  } catch {
    // Private windows can refuse storage: the drill still works, it just won't remember.
  }
}

/** Picks a round from the pool: what was missed before comes first, and the rest is random. */
export function pickRound<T extends { id: string }>(pool: T[], missed: string[]): T[] {
  const first = shuffle(pool.filter((e) => missed.includes(e.id))).slice(0, ROUND - 4);
  const rest = shuffle(pool.filter((e) => !first.includes(e))).slice(0, ROUND - first.length);
  return shuffle([...first, ...rest]);
}

/**
 * Name the thing from its description, ten at a time. Missed ones are kept in the browser under `storageKey` and come
 * back next round. `makeRound` returns null while its data is still loading; the round starts once it has arrived.
 */
export function ChoiceDrill({
  title,
  text,
  storageKey,
  makeRound,
  failed = false,
  onLoad,
  look = "names",
  optionPrefix,
  answer,
}: {
  title: string;
  text: string;
  storageKey: string;
  makeRound: (missed: string[]) => DrillQuestion[] | null;
  failed?: boolean;
  onLoad?: () => void;
  /** Options are short numbers, or names. */
  look?: "numbers" | "names";
  /** Read out before each option: "Article". */
  optionPrefix?: string;
  /** What is said after an answer, before the tip. */
  answer: (q: DrillQuestion, right: boolean) => string;
}) {
  const [wanted, setWanted] = useState(false);
  const [round, setRound] = useState<DrillQuestion[] | null>(null);
  const [at, setAt] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const heading = useRef<HTMLParagraphElement>(null);

  function begin() {
    const next = makeRound(readMissed(storageKey));
    if (!next) {
      setWanted(true);
      onLoad?.();
      return;
    }
    setRound(next);
    setAt(0);
    setScore(0);
    setPicked(null);
    setWanted(false);
  }
  useEffect(() => {
    if (wanted && makeRound([])) begin();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the data arrives
  }, [wanted, makeRound]);
  // Keyboard and screen reader users land on the new question.
  useEffect(() => {
    if (round) heading.current?.focus({ preventScroll: true });
  }, [round, at]);

  const q = round?.[at];

  function pick(option: string) {
    if (!q || picked) return;
    setPicked(option);
    const right = option === q.id;
    if (right) setScore((n) => n + 1);
    const missed = readMissed(storageKey).filter((x) => x !== q.id);
    saveMissed(storageKey, right ? missed : [...missed, q.id]);
  }

  return (
    <div className="rounded-3xl border bg-card p-5 sm:p-8" data-keep-tab-bar={q ? "" : undefined}>
      {!round ? (
        <div className="flex flex-col items-start gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-lg font-semibold">{title}</p>
            <p className="mt-1 max-w-lg text-muted-foreground">{text}</p>
            {failed && <p className="mt-2 text-sm text-danger">That didn&apos;t load. Check your connection and try again.</p>}
          </div>
          <Button size="lg" onClick={begin} disabled={wanted && !failed} className="shrink-0">
            {wanted && !failed ? "Loading…" : "Start the drill"}
          </Button>
        </div>
      ) : q ? (
        <div>
          <div className="flex items-center justify-between text-sm text-muted-foreground tabular-nums">
            <span>
              {at + 1} of {round.length}
            </span>
            <span>{score} right</span>
          </div>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden="true">
            <div className="h-full rounded-full bg-primary transition-[width] duration-500" style={{ width: `${((at + (picked ? 1 : 0)) / round.length) * 100}%` }} />
          </div>
          <p ref={heading} tabIndex={-1} className="mt-6 min-h-20 text-lg leading-relaxed font-medium text-pretty outline-none focus-visible:outline-none sm:text-xl">
            {q.clue}
          </p>
          <div className={cn("mt-5 grid grid-cols-2 gap-3", look === "numbers" && "sm:grid-cols-4")}>
            {q.options.map((o) => {
              const right = picked && o.id === q.id;
              const wrong = picked === o.id && !right;
              return (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => pick(o.id)}
                  aria-disabled={picked ? true : undefined}
                  className={cn(
                    "min-h-16 rounded-2xl border font-semibold transition-colors",
                    look === "numbers" ? "font-display text-2xl tabular-nums" : "min-w-0 px-3 py-2 text-balance hyphens-auto sm:text-lg",
                    !picked && "hover:border-primary hover:bg-primary-soft",
                    right && "border-success bg-success-soft text-success-soft-foreground",
                    wrong && "border-danger bg-danger-soft text-danger-soft-foreground",
                    picked && !right && !wrong && "text-muted-foreground",
                  )}
                >
                  {optionPrefix && <span className="sr-only">{optionPrefix} </span>}
                  {o.label}
                  {right && <span className="sr-only">, correct</span>}
                  {wrong && <span className="sr-only">, your answer, wrong</span>}
                </button>
              );
            })}
          </div>
          <div aria-live="polite" className="mt-5 min-h-24">
            {picked && (
              <div className="flex animate-in flex-col gap-4 duration-300 fade-in-0 sm:flex-row sm:items-center sm:justify-between">
                <p className="min-w-0 text-[0.9375rem] text-muted-foreground">
                  <span className="font-medium text-foreground">{answer(q, picked === q.id)}</span> {q.tip}{" "}
                  {/* On the same page a plain link, so the card it points at opens. */}
                  {q.href.startsWith("#") ? (
                    <a href={q.href} className={readIt}>
                      Read it
                    </a>
                  ) : (
                    <Link href={q.href} className={readIt}>
                      Read it
                    </Link>
                  )}
                </p>
                <Button
                  onClick={() => {
                    setPicked(null);
                    setAt(at + 1);
                  }}
                  className="shrink-0"
                >
                  {at + 1 === round.length ? "See your score" : "Next"} <ArrowRight />
                </Button>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="py-4 text-center">
          <p ref={heading} tabIndex={-1} className="font-display text-4xl font-semibold tabular-nums outline-none focus-visible:outline-none">
            {score} / {round.length}
          </p>
          <p className="mt-2 text-muted-foreground">
            {score === round.length ? "Every one right." : "The ones you missed will come up again in the next round."}
          </p>
          <Button size="lg" onClick={begin} className="mt-5">
            <RotateCcw /> Another round
          </Button>
        </div>
      )}
    </div>
  );
}
