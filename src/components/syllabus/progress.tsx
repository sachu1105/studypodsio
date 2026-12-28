"use client";

import Link from "next/link";
import { ArrowRight, Check, Trophy } from "lucide-react";
import { usePathname } from "next/navigation";
import { createContext, useContext, useEffect, useId, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

type Loaded = { signedIn: boolean; completed: Set<string> };
type ProgressState = { loaded: Loaded | null; nextTopicId: string | null };

const ProgressContext = createContext<ProgressState>({ loaded: null, nextTopicId: null });

/**
 * Loads the signed-in user's completed topics after hydration, so the page itself stays static.
 * `topicOrder` is every topic id in syllabus order: the first one not yet completed is "up next".
 */
export function SyllabusProgressProvider({
  examSlug,
  topicOrder,
  children,
}: {
  examSlug: string;
  topicOrder: string[];
  children: React.ReactNode;
}) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/progress?exam=${encodeURIComponent(examSlug)}`, { cache: "no-store", signal: controller.signal })
      .then(async (r) => {
        if (!r.ok) return setLoaded({ signedIn: false, completed: new Set() });
        const data = (await r.json()) as { signedIn: boolean; completed: string[] };
        setLoaded({ signedIn: data.signedIn, completed: new Set(data.completed) });
      })
      .catch((err: unknown) => {
        if ((err as Error)?.name !== "AbortError") setLoaded({ signedIn: false, completed: new Set() });
      });
    return () => controller.abort();
  }, [examSlug]);

  const value = useMemo<ProgressState>(() => {
    if (!loaded) return { loaded, nextTopicId: null };
    const next = topicOrder.find((id) => !loaded.completed.has(id)) ?? null;
    return { loaded, nextTopicId: next };
  }, [loaded, topicOrder]);

  return <ProgressContext.Provider value={value}>{children}</ProgressContext.Provider>;
}

/** loaded is null until it is known whether the student is signed in. */
export const useSyllabusProgress = () => useContext(ProgressContext);

export function TopicTick({ topicId }: { topicId: string }) {
  const { loaded } = useContext(ProgressContext);
  const done = loaded?.completed.has(topicId) ?? false;
  return (
    <span
      className={cn(
        "flex size-6 shrink-0 items-center justify-center rounded-full border transition-colors",
        done ? "border-success bg-success text-white dark:text-background" : "border-input bg-card",
      )}
    >
      {done && <Check className="size-3.5" strokeWidth={3} aria-hidden="true" />}
      <span className="sr-only">{done ? "Completed" : "Not completed"}</span>
    </span>
  );
}

/** "Up next" on the first unfinished topic for signed-in students; "Start here" on topic 1 for everyone else. */
export function TopicBadge({ topicId, isFirst }: { topicId: string; isFirst: boolean }) {
  const { loaded, nextTopicId } = useContext(ProgressContext);
  if (!loaded) return null;
  const label = loaded.signedIn ? (nextTopicId === topicId ? "Up next" : null) : isFirst ? "Start here" : null;
  if (!label) return null;
  return (
    <span className="shrink-0 rounded-full bg-primary px-2.5 py-0.5 text-xs font-semibold text-primary-foreground">
      {label}
    </span>
  );
}

export function SubjectProgress({ topicIds }: { topicIds: string[] }) {
  const { loaded } = useContext(ProgressContext);
  if (!loaded?.signedIn || topicIds.length === 0) return null;
  const done = topicIds.filter((id) => loaded.completed.has(id)).length;
  const pct = Math.round((done / topicIds.length) * 100);
  return (
    <span className="flex shrink-0 items-center gap-2.5">
      <span className="text-sm text-muted-foreground tabular-nums">
        {done}/{topicIds.length}
        <span className="sr-only"> done</span>
      </span>
      <span className="hidden h-1.5 w-16 overflow-hidden rounded-full bg-muted sm:block" aria-hidden="true">
        <span className="block h-full rounded-full bg-ink transition-[width]" style={{ width: `${pct}%` }} />
      </span>
    </span>
  );
}

function Ring({ pct }: { pct: number }) {
  // Unique per instance: the card renders twice (phone and desktop placements) and gradient ids must not clash.
  const gradientId = useId();
  const r = 26;
  const c = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 64 64" className="size-16 shrink-0 -rotate-90" aria-hidden="true">
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style={{ stopColor: "var(--ink-from)" }} />
          <stop offset="1" style={{ stopColor: "var(--ink-to)" }} />
        </linearGradient>
      </defs>
      <circle cx="32" cy="32" r={r} fill="none" strokeWidth="6" className="stroke-muted" />
      <circle
        cx="32"
        cy="32"
        r={r}
        fill="none"
        strokeWidth="6"
        strokeLinecap="round"
        stroke={`url(#${gradientId})`}
        strokeDasharray={c}
        strokeDashoffset={c * (1 - pct / 100)}
        className="transition-[stroke-dashoffset] duration-700"
      />
    </svg>
  );
}

export type ProgressTopic = { id: string; title: string; href: string };

/** Sidebar card: progress ring and a one-tap "continue" to the next unfinished topic. */
export function OverallProgress({
  topics,
  testsHref,
  className,
}: {
  topics: ProgressTopic[];
  testsHref: string;
  className?: string;
}) {
  const { loaded, nextTopicId } = useContext(ProgressContext);
  const pathname = usePathname();
  const total = topics.length;

  if (total === 0) return null;
  if (!loaded) return <Skeleton className={cn("h-[9.5rem] rounded-2xl", className)} />;

  if (!loaded.signedIn) {
    return (
      <div className={cn("rounded-2xl border bg-card p-5", className)}>
        <div className="flex items-center gap-4">
          <Ring pct={0} />
          <div className="min-w-0">
            <p className="font-semibold">Track your progress</p>
            <p className="mt-0.5 text-sm text-muted-foreground">Sign in free to tick off topics as you go.</p>
          </div>
        </div>
        <Button asChild variant="outline" className="mt-4 w-full">
          <Link href={`/login?next=${encodeURIComponent(pathname)}`}>Sign in to track</Link>
        </Button>
      </div>
    );
  }

  const done = topics.filter((t) => loaded.completed.has(t.id)).length;
  const pct = Math.round((done / total) * 100);
  const next = topics.find((t) => t.id === nextTopicId);

  return (
    <div className={cn("rounded-2xl border bg-card p-5", className)}>
      <div className="flex items-center gap-4">
        <div className="relative">
          <Ring pct={pct} />
          <span className="absolute inset-0 grid place-items-center font-display text-sm font-semibold tabular-nums">
            {pct}%
          </span>
        </div>
        <div className="min-w-0">
          <p className="font-semibold">Your progress</p>
          <p className="mt-0.5 text-sm text-muted-foreground tabular-nums">
            {done} of {total} topics done
          </p>
        </div>
      </div>
      <div className="sr-only" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Topics completed" />

      {next ? (
        <Link
          href={next.href}
          className="group mt-4 flex items-center gap-3 rounded-xl bg-primary-soft px-4 py-3 text-primary-soft-foreground transition-colors hover:bg-primary-soft/70"
        >
          <span className="min-w-0 flex-1">
            <span className="block text-xs font-semibold tracking-wide uppercase opacity-80">
              {done === 0 ? "Start with" : "Continue"}
            </span>
            <span className="block truncate font-medium">{next.title}</span>
          </span>
          <ArrowRight className="size-4 shrink-0 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
        </Link>
      ) : (
        <Link
          href={testsHref}
          className="group mt-4 flex items-center gap-3 rounded-xl bg-success-soft px-4 py-3 text-success-soft-foreground"
        >
          <Trophy className="size-5 shrink-0" aria-hidden="true" />
          <span className="min-w-0 flex-1 font-medium">Syllabus complete. Try a previous year paper</span>
          <ArrowRight className="size-4 shrink-0 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
        </Link>
      )}
    </div>
  );
}
