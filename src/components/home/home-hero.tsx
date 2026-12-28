"use client";

import Link from "next/link";
import { ArrowRight, Newspaper, Timer } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { FreeQuestions } from "@/components/home/free-questions";
import { OptionButton } from "@/components/practice/option-button";
import {
  OverallProgress,
  useSyllabusProgress,
  type ProgressTopic,
} from "@/components/syllabus/progress";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { FreeQuestion } from "@/lib/free-questions";
import { cn } from "@/lib/utils";

/**
 * The rounded stage at the top of the home page. Below lg the first free question is right there to answer. From lg
 * up the stage shows the tilted preview card, and "Try 5 free questions" swaps it for the real ones. Signed-in
 * students get "continue" instead. The page is static, so it always arrives in its signed-out form.
 */
export function HomeHero({
  questions,
  topics,
  examPath,
  hasPapers,
  intro,
  stats,
}: {
  questions: FreeQuestion[];
  topics: ProgressTopic[];
  examPath: string | null;
  /** False until a previous paper is published: then nothing here may lead to the papers. */
  hasPapers: boolean;
  intro: React.ReactNode;
  stats: React.ReactNode;
}) {
  const progress = useSyllabusProgress();
  // Only a hint to avoid showing the question for a moment; /api/progress decides who is signed in.
  const [hasSession, setHasSession] = useState(false);
  useEffect(() => setHasSession(document.cookie.includes("-auth-token")), []);

  const [started, setStarted] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (started)
      panel.current?.querySelector<HTMLElement>('[role="group"]')?.focus({ preventScroll: true });
  }, [started]);

  const student = topics.length > 0 && Boolean(progress.loaded?.signedIn);
  const waiting = topics.length > 0 && !progress.loaded && hasSession;
  const next = student ? topics.find((t) => t.id === progress.nextTopicId) : undefined;
  const canTry = !student && !waiting && questions.length > 0;
  const trying = started && canTry;
  // The main button when there is no question to try and nothing to continue.
  const fallback = hasPapers
    ? { href: "/pyq", label: "See the previous papers" }
    : examPath
      ? { href: examPath, label: "Start with the syllabus" }
      : { href: "/current-affairs", label: "Read current affairs" };

  return (
    <div
      className={cn(
        "relative isolate overflow-clip rounded-[2rem] border bg-subtle transition-[min-height] duration-500 motion-reduce:transition-none lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]",
        // Room for an answered question, so the page below stays put while someone plays.
        trying ? "lg:min-h-[47rem]" : "lg:min-h-[36rem]",
      )}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(70%_90%_at_100%_100%,var(--primary-soft),transparent_70%)]"
      />

      <div className="flex flex-col items-center px-4 pt-4 text-center sm:px-12 sm:pt-12 lg:items-start lg:py-20 lg:pr-4 lg:pl-14 lg:text-left xl:pl-16">
        {intro}
        <div className={cn("mt-8 hidden gap-3 lg:flex", !next && "flex-wrap")}>
          {waiting ? (
            <Skeleton className="h-12 w-80 rounded-full" />
          ) : (
            <>
              {next ? (
                <Button asChild size="lg">
                  {/* The topic goes under the buttons: a long name in here pushed the second button to a new line. */}
                  <Link href={next.href} aria-label={`Continue: ${next.title}`}>
                    Continue <ArrowRight />
                  </Link>
                </Button>
              ) : (
                canTry &&
                !trying && (
                  <Button size="lg" onClick={() => setStarted(true)}>
                    Try {questions.length} free questions <ArrowRight />
                  </Button>
                )
              )}
              {!next && !hasPapers && !canTry && (
                <Button asChild size="lg">
                  <Link href={fallback.href}>
                    {fallback.label} <ArrowRight />
                  </Link>
                </Button>
              )}
              {hasPapers && (
                <Button asChild size="lg" variant="outline">
                  <Link href="/pyq">
                    <Timer /> Attempt a past paper
                  </Link>
                </Button>
              )}
              {!next && (!canTry || trying) && (
                <Button asChild size="lg" variant="outline">
                  <Link href="/current-affairs">
                    <Newspaper /> Current affairs
                  </Link>
                </Button>
              )}
            </>
          )}
        </div>
        {next && (
          <p className="mt-3 hidden max-w-full truncate text-sm text-muted-foreground lg:block">
            Up next: <span className="font-medium text-foreground">{next.title}</span>
          </p>
        )}
        {stats}
      </div>

      <div
        ref={panel}
        className={cn(
          "mx-auto w-full max-w-xl px-3 pt-4 pb-3 sm:px-6 sm:pt-8 sm:pb-10",
          trying
            ? "motion-reduce:animate-none lg:animate-in lg:self-start lg:pt-20 lg:pr-10 lg:pb-8 lg:duration-500 lg:fade-in-0 lg:zoom-in-95"
            : "lg:hidden",
        )}
      >
        {waiting ? (
          <Skeleton className="h-60 rounded-2xl" />
        ) : student ? (
          <div className="space-y-3 text-left">
            <OverallProgress topics={topics} testsHref="/pyq" />
            {hasPapers && (
              <Button asChild size="lg" variant="outline" className="w-full">
                <Link href="/pyq">
                  <Timer /> Attempt a past paper
                </Link>
              </Button>
            )}
          </div>
        ) : questions.length === 0 ? (
          <Button asChild size="lg" className="w-full">
            <Link href={fallback.href}>
              {fallback.label} <ArrowRight />
            </Link>
          </Button>
        ) : (
          <FreeQuestions questions={questions} examPath={examPath} />
        )}
      </div>

      {!trying && <PreviewCard hasPapers={hasPapers} />}
    </div>
  );
}

/**
 * A real screen from the app (a practice question) instead of a stock illustration. Bigger than its column and
 * tilted, so the stage's right and bottom edges crop it, as if the app continues past the frame.
 */
function PreviewCard({ hasPapers }: { hasPapers: boolean }) {
  return (
    <figure aria-label="Example: a question in practice mode" className="relative hidden lg:block">
      <div
        aria-hidden="true"
        className="absolute top-[9.5rem] left-6 w-[46rem] origin-top-left [transform:perspective(2200px)_rotateX(16deg)_rotateY(-14deg)_rotateZ(5deg)]"
      >
        <div className="rounded-[1.75rem] border bg-card/70 p-2.5 shadow-2xl shadow-black/10 backdrop-blur">
          <div className="rounded-[1.25rem] border bg-card p-7 text-left">
            <div className="flex items-center justify-between gap-3 text-sm">
              <span className="rounded-full bg-primary-soft px-2.5 py-0.5 text-xs font-semibold text-primary-soft-foreground">
                {hasPapers ? "Previous paper · practice mode" : "Practice mode"}
              </span>
              <span className="text-muted-foreground tabular-nums">Question 3 of 100</span>
            </div>
            <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-muted">
              <div className="h-full w-1/6 rounded-full bg-ink" />
            </div>
            <p className="mt-6 text-xl font-medium">
              Which Article of the Constitution guarantees equality before law?
            </p>
            <div className="mt-5 grid grid-cols-2 gap-3">
              <OptionButton letter="a" text="Article 14" state="correct" disabled />
              <OptionButton letter="b" text="Article 19" state="dimmed" disabled />
              <OptionButton letter="c" text="Article 21" state="dimmed" disabled />
              <OptionButton letter="d" text="Article 32" state="dimmed" disabled />
            </div>
            <div className="mt-5 rounded-xl bg-success-soft px-4 py-3 text-sm text-success-soft-foreground">
              <span className="font-semibold">Correct.</span> Article 14 guarantees equality before
              law and equal protection of the laws to every person in India.
            </div>
            <div className="mt-6 flex items-center justify-between border-t pt-5 text-sm">
              <span className="text-muted-foreground">3 of 100 answered · 3 correct</span>
              <span className="rounded-full bg-primary px-4 py-2 font-medium text-primary-foreground">
                Next question
              </span>
            </div>
          </div>
        </div>
      </div>
    </figure>
  );
}
