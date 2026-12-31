"use client";

import Link from "next/link";
import { ArrowRight, RotateCcw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useConstitutionIndex } from "@/components/constitution/use-index";
import { Button } from "@/components/ui/button";
import type { IndexEntry } from "@/lib/constitution/types";
import { cn } from "@/lib/utils";

const ROUND = 10;
const KEY = "studypods.constitution.missed";

type Question = { entry: IndexEntry; options: string[] };

const shuffle = <T,>(list: T[]) => {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

function readMissed(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(saved) ? saved.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}
function saveMissed(ids: string[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(ids));
  } catch {
    // Private windows can refuse storage: the drill still works, it just won't remember.
  }
}

/** Numbers you missed before come first. Wrong options are the ones people really confuse: twins and neighbours. */
function newRound(pool: IndexEntry[]): Question[] {
  const missed = readMissed();
  const first = shuffle(pool.filter((e) => missed.includes(e.id))).slice(0, ROUND - 4);
  const rest = shuffle(pool.filter((e) => !first.includes(e))).slice(0, ROUND - first.length);
  return shuffle([...first, ...rest]).map((entry) => {
    const at = pool.indexOf(entry);
    const near = shuffle(pool.slice(Math.max(0, at - 5), at + 6).filter((e) => e !== entry)).map((e) => e.id);
    const twin = entry.twin && pool.some((e) => e.id === entry.twin) ? [entry.twin] : [];
    const wrong = [...new Set([...twin, ...near])].slice(0, 3);
    return { entry, options: shuffle([entry.id, ...wrong]) };
  });
}

/** "Which Article is this?", ten at a time. Missed numbers are kept in the browser and come back next round. */
export function NumberDrill() {
  const { index, failed, start } = useConstitutionIndex();
  const [wanted, setWanted] = useState(false);
  const [round, setRound] = useState<Question[] | null>(null);
  const [at, setAt] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const heading = useRef<HTMLParagraphElement>(null);

  function begin() {
    if (!index) {
      setWanted(true);
      start();
      return;
    }
    setRound(newRound(index.filter((e) => e.kind === "article" && e.fav && !e.omitted)));
    setAt(0);
    setScore(0);
    setPicked(null);
    setWanted(false);
  }
  useEffect(() => {
    if (wanted && index) begin();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the data arrives
  }, [wanted, index]);
  // Keyboard and screen reader users land on the new question.
  useEffect(() => {
    if (round) heading.current?.focus({ preventScroll: true });
  }, [round, at]);

  const q = round?.[at];

  function pick(option: string) {
    if (!q || picked) return;
    setPicked(option);
    const right = option === q.entry.id;
    if (right) setScore((n) => n + 1);
    const missed = readMissed().filter((x) => x !== q.entry.id);
    saveMissed(right ? missed : [...missed, q.entry.id]);
  }

  return (
    <div className="rounded-3xl border bg-card p-5 sm:p-8" data-keep-tab-bar={q ? "" : undefined}>
      {!round ? (
        <div className="flex flex-col items-start gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-lg font-semibold">Which Article is this?</p>
            <p className="mt-1 max-w-lg text-muted-foreground">
              Ten quick questions. The wrong options are the numbers people really confuse, and the ones you miss come back next time.
            </p>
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
            {q.entry.gist}
          </p>
          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {q.options.map((o) => {
              const right = picked && o === q.entry.id;
              const wrong = picked === o && !right;
              return (
                <button
                  key={o}
                  type="button"
                  onClick={() => pick(o)}
                  aria-disabled={picked ? true : undefined}
                  className={cn(
                    "h-16 rounded-2xl border font-display text-2xl font-semibold tabular-nums transition-colors",
                    !picked && "hover:border-primary hover:bg-primary-soft",
                    right && "border-success bg-success-soft text-success-soft-foreground",
                    wrong && "border-danger bg-danger-soft text-danger-soft-foreground",
                    picked && !right && !wrong && "text-muted-foreground",
                  )}
                >
                  <span className="sr-only">Article </span>
                  {o}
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
                  <span className="font-medium text-foreground">
                    {picked === q.entry.id ? "Correct." : `It's ${q.entry.id}.`} {q.entry.title}.
                  </span>{" "}
                  {q.entry.tip}{" "}
                  <Link href={q.entry.href} className="font-medium whitespace-nowrap text-primary underline underline-offset-4">
                    Read it
                  </Link>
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
            {score === round.length ? "Every number right." : "The ones you missed will come up again in the next round."}
          </p>
          <Button size="lg" onClick={begin} className="mt-5">
            <RotateCcw /> Another ten
          </Button>
        </div>
      )}
    </div>
  );
}
