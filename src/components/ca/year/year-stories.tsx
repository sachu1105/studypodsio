"use client";

import * as React from "react";
import { Eye, EyeOff } from "lucide-react";
import { UnlockLink } from "@/components/ca/unlock";
import { SourceLink } from "@/components/ca/ca-item";
import { Button } from "@/components/ui/button";
import type { YearStory, YearTopic } from "@/lib/ca/years";
import { cn } from "@/lib/utils";

/** All topics, with a side list of them and the "Test yourself" switch, which leaves only the questions showing. */
export function YearStories({ topics, children }: { topics: YearTopic[]; children?: React.ReactNode }) {
  const [testing, setTesting] = React.useState(false);
  const [open, setOpen] = React.useState<ReadonlySet<string>>(new Set());
  const locked = topics.some((t) => t.stories.some((s) => s.unlock));
  const total = topics.reduce((n, t) => n + t.stories.length, 0);

  // Paper has nothing to tap: print the stories in full.
  React.useEffect(() => {
    const show = () => setTesting(false);
    window.addEventListener("beforeprint", show);
    return () => window.removeEventListener("beforeprint", show);
  }, []);

  return (
    <div className="mt-10 grid grid-cols-[minmax(0,1fr)] gap-x-14 gap-y-8 sm:mt-14 lg:grid-cols-[15rem_minmax(0,1fr)]">
      <aside className="print:hidden lg:sticky lg:top-24 lg:self-start" aria-label="Topics and self-test">
        <nav aria-label="Topics">
          <ul className="flex flex-wrap gap-x-5 gap-y-1 lg:block">
            {topics.map((t) => (
              <li key={t.id}>
                <a href={`#${t.id}`} className="flex items-center gap-2.5 py-1.5 font-medium hover:text-primary">
                  <span className="size-3 shrink-0 rounded-[3px]" style={{ background: `var(--year-${t.tone})` }} aria-hidden="true" />
                  {t.title}
                  <span className="font-normal text-muted-foreground tabular-nums lg:ml-auto">{t.stories.length}</span>
                </a>
              </li>
            ))}
          </ul>
        </nav>
        {/* Without the bundle there are no answers to test against. */}
        <div className={cn("mt-5 rounded-2xl bg-primary-soft p-4 text-primary-soft-foreground", locked && "hidden")}>
          <p className="text-sm" role="status">
            {testing
              ? `${open.size} of ${total} answers opened.`
              : "Hide the stories and see only the question each one could bring in the exam."}
          </p>
          <Button
            type="button"
            size="sm"
            className="mt-3"
            onClick={() => {
              setOpen(new Set());
              setTesting(!testing);
            }}
          >
            {testing ? <Eye /> : <EyeOff />}
            {testing ? "Show all stories" : "Test yourself"}
          </Button>
        </div>
      </aside>

      <div className="max-w-3xl min-w-0 space-y-16">
        {topics.map((t) => (
          <section key={t.id} id={t.id} aria-labelledby={`${t.id}-h`} className="scroll-mt-24">
            <h2 id={`${t.id}-h`} className="text-3xl font-medium sm:text-4xl">
              {t.title}
            </h2>
            <div className="mt-4">
              {t.stories.map((s) => (
                <Story
                  key={s.id}
                  story={s}
                  tone={t.tone}
                  hidden={testing && !open.has(s.id)}
                  testing={testing}
                  onOpen={() => setOpen((now) => new Set(now).add(s.id))}
                />
              ))}
            </div>
          </section>
        ))}
        {children}
      </div>
    </div>
  );
}

function Story({
  story: s,
  tone,
  hidden,
  testing,
  onOpen,
}: {
  story: YearStory;
  tone: number;
  hidden: boolean;
  testing: boolean;
  onOpen: () => void;
}) {
  const heading = React.useRef<HTMLHeadingElement>(null);
  const opened = React.useRef(false);
  // The button that was pressed is gone, so take the reader to the answer.
  React.useEffect(() => {
    if (!hidden && opened.current) heading.current?.focus({ preventScroll: true });
    opened.current = false;
  }, [hidden]);

  if (hidden) {
    return (
      <article id={s.id} className="scroll-mt-24 border-t py-5">
        <h3 className="text-lg leading-snug font-medium text-pretty">{s.ask}</h3>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="mt-3"
          aria-label={`Show answer: ${s.ask}`}
          onClick={() => {
            opened.current = true;
            onOpen();
          }}
        >
          Show answer
        </Button>
      </article>
    );
  }

  const big = Boolean(s.figure);
  return (
    <article
      id={s.id}
      aria-labelledby={`${s.id}-t`}
      className={cn(
        "scroll-mt-24 break-inside-avoid",
        big ? "my-6 rounded-3xl bg-muted p-5 sm:p-8" : "border-t py-6 sm:grid sm:grid-cols-[7.5rem_minmax(0,1fr)] sm:gap-x-5",
      )}
    >
      {s.figure ? (
        <div className="mb-5">
          <p className="font-display text-5xl leading-none font-semibold tracking-[-0.045em] tabular-nums sm:text-7xl">{s.figure.value}</p>
          <p className="mt-2 text-muted-foreground">{s.figure.label}</p>
        </div>
      ) : (
        <p className="mb-1 flex items-center gap-2 self-start text-sm text-muted-foreground sm:mb-0 sm:pt-1">
          <span className="size-2.5 shrink-0 rounded-[3px]" style={{ background: `var(--year-${tone})` }} aria-hidden="true" />
          {s.when}
        </p>
      )}
      <div className="min-w-0">
        <h3
          id={`${s.id}-t`}
          ref={heading}
          tabIndex={-1}
          className="font-display text-xl leading-snug font-medium tracking-[-0.015em] text-pretty outline-none sm:text-2xl"
        >
          {s.title}
        </h3>
        {big && <p className="mt-1 text-sm text-muted-foreground">{s.when}</p>}
        {s.unlock && <UnlockLink bundleId={s.unlock} title={s.title} className="mt-2" />}
        {s.text && <p className="mt-2 leading-7 text-pretty">{s.text}</p>}
        {s.caution && (
          <p className="mt-3 rounded-lg bg-warning-soft px-3 py-2 text-sm text-warning-soft-foreground">{s.caution}</p>
        )}
        {!s.unlock && (
          <>
            <dl className="mt-4">
              <dt className="text-sm text-muted-foreground">{s.ask}</dt>
              <dd className={cn("font-semibold text-primary", testing && "text-lg")}>{s.answer}</dd>
            </dl>
            <SourceLink name={s.source.name} url={s.source.url} className="mt-3" />
          </>
        )}
      </div>
    </article>
  );
}
