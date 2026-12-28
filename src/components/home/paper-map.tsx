"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type MapTopic = { slug: string; title: string; count: number; href: string | null };

/**
 * The most asked topics of one real paper, beside a dot for each of its questions. Choosing a topic lights up its
 * dots, to show how much of the paper it is worth; the button under the dots is what opens the topic.
 */
export function PaperMap({
  questions,
  topics,
  year,
  children,
}: {
  /** The topic slug of every question, in paper order. */
  questions: string[];
  topics: MapTopic[];
  year: number;
  children: React.ReactNode;
}) {
  const [active, setActive] = useState(topics[0].slug);
  const current = topics.find((t) => t.slug === active)!;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-x-14 gap-y-5 lg:grid-cols-2">
      <div>
        {children}
        <ul className="mt-5">
          {topics.map((t, i) => (
            <li key={t.slug} className={cn("-mx-3", i >= 4 && "max-sm:hidden")}>
              <button
                type="button"
                aria-pressed={t.slug === active}
                onClick={() => setActive(t.slug)}
                className={cn(
                  "flex min-h-12 w-full cursor-pointer items-center justify-between gap-4 rounded-xl px-3 text-left transition-colors",
                  t.slug === active
                    ? "bg-primary-soft font-semibold text-primary-soft-foreground"
                    : "hover:bg-muted",
                )}
              >
                <span className="min-w-0 truncate">{t.title}</span>
                <span className="shrink-0 font-display text-xl font-semibold tabular-nums">
                  {t.count}
                  <span className="sr-only"> questions</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>

      <div className="flex flex-col justify-between gap-6 rounded-[2rem] border bg-card p-5 sm:p-8">
        <div
          aria-hidden="true"
          className="grid grid-cols-[repeat(20,minmax(0,1fr))] gap-1 sm:gap-2"
        >
          {questions.map((slug, i) => {
            const lit = slug === active;
            return (
              <span
                key={i}
                // Lit dots come on left to right, one short sweep per choice.
                style={{ transitionDelay: lit ? `${(i % 20) * 15}ms` : "0ms" }}
                className={cn(
                  "aspect-square rounded-full transition duration-300 motion-reduce:transition-none",
                  lit ? "scale-110 bg-primary" : "bg-foreground/10",
                )}
              />
            );
          })}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
          <p aria-live="polite" className="flex items-center gap-3">
            <span className="font-display text-5xl leading-none font-semibold tracking-[-0.04em] text-primary tabular-nums">
              {current.count}
            </span>
            <span className="text-sm leading-snug text-muted-foreground">
              of {questions.length} questions in {year}
              <span className="block text-base font-semibold text-foreground">{current.title}</span>
            </span>
          </p>
          {current.href && (
            <Button asChild className="max-sm:w-full">
              <Link href={current.href}>
                Practise this topic <ArrowRight />
              </Link>
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
