"use client";

import * as React from "react";
import Link from "next/link";
import { DialArt } from "@/components/ca/year/dial-art";
import { byDate, type YearEdition } from "@/lib/ca/years";
import { cn } from "@/lib/utils";

const SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const LONG = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const plural = (n: number) => `${n} ${n === 1 ? "story" : "stories"}`;

/** The dial with its twelve month buttons, and beside it the stories of the picked month. */
export function YearDial({ edition, children }: { edition: YearEdition; children: React.ReactNode }) {
  const [month, setMonth] = React.useState<number | null>(null);
  const all = edition.topics
    .flatMap((t) => t.stories.map((s) => ({ ...s, tone: t.tone })))
    .sort(byDate);
  const inMonth = (m: number) => all.filter((s) => s.month === m);
  const shown = month ? inMonth(month) : all.filter((s) => s.figure);
  const pick = (m: number) => setMonth((now) => (now === m ? null : m));

  return (
    <div className="year-stage overflow-clip rounded-[2rem] print:hidden">
      <div className="grid items-center gap-x-10 gap-y-8 px-4 py-8 sm:px-10 sm:py-12 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:px-14">
        <div className="lg:col-start-2 lg:row-start-1 lg:self-end">{children}</div>

        <div className="relative mx-auto aspect-square w-full max-w-[36rem] lg:col-start-1 lg:row-span-2 lg:row-start-1">
          <DialArt edition={edition} month={month} onPick={pick} className="size-full" />
          <div className="pointer-events-none absolute inset-0 grid place-content-center text-center" aria-hidden="true">
            <span className="font-display text-[clamp(2.25rem,11vw,4.25rem)] leading-none font-semibold tracking-[-0.05em] tabular-nums">
              {month ? SHORT[month - 1] : edition.year}
            </span>
            <span className="mt-1.5 text-sm text-(--year-dim)">{plural(month ? inMonth(month).length : all.length)}</span>
          </div>
          <div role="group" aria-label="Pick a month">
            {SHORT.map((label, i) => {
              const a = ((i * 30 - 90) * Math.PI) / 180;
              const at = (v: number) => `${(50 + 45.8 * v).toFixed(2)}%`;
              return (
                <button
                  key={label}
                  type="button"
                  aria-pressed={month === i + 1}
                  aria-label={`${label}, ${plural(inMonth(i + 1).length)}`}
                  onClick={() => pick(i + 1)}
                  style={{ left: at(Math.cos(a)), top: at(Math.sin(a)) }}
                  className={cn(
                    "absolute h-8 min-w-10 -translate-1/2 cursor-pointer rounded-full px-2 text-sm font-medium transition-colors focus-visible:outline-(--year-ink)",
                    month === i + 1 ? "bg-(--year-ink) text-(--year-stage)" : "text-(--year-dim) hover:text-(--year-ink)",
                  )}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        <section aria-labelledby="dial-list" className="lg:col-start-2 lg:min-h-[21rem] lg:self-start">
          <div className="flex min-h-8 items-center justify-between gap-3">
            <h2 id="dial-list" aria-live="polite" className="text-lg font-medium">
              {month ? LONG[month - 1] : "The year's biggest stories"}
            </h2>
            {month && (
              <button
                type="button"
                onClick={() => setMonth(null)}
                className="h-8 cursor-pointer text-sm text-(--year-dim) underline underline-offset-4 hover:text-(--year-ink) focus-visible:outline-(--year-ink)"
              >
                Whole year
              </button>
            )}
          </div>
          {shown.length ? (
            <ul className="mt-2">
              {shown.map((s) => (
                <li key={s.id} className="border-t border-(--year-line)">
                  <a href={`#${s.id}`} className="group flex items-start gap-3 py-2.5 focus-visible:outline-(--year-ink)">
                    <span className="mt-1.5 size-3 shrink-0 rounded-[3px]" style={{ background: `var(--year-${s.tone})` }} aria-hidden="true" />
                    <span className="min-w-0">
                      <span className="block leading-snug group-hover:underline group-hover:underline-offset-4">{s.title}</span>
                      <span className="text-sm text-(--year-dim)">{s.when}</span>
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 border-t border-(--year-line) py-3 text-(--year-dim)">
              Nothing from this month is in the edition yet.{" "}
              <Link href="/current-affairs" className="text-(--year-ink) underline underline-offset-4 focus-visible:outline-(--year-ink)">
                Read the daily editions
              </Link>
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
