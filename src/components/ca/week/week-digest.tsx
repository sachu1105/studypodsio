"use client";

import * as React from "react";
import { ChevronDown, Eye, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CA_CATEGORY_LABELS, formatCaWeekday, type CaCategoryKey } from "@/lib/ca/constants";
import type { GkPart } from "@/lib/ca/static-gk";
import { cn } from "@/lib/utils";

export type WeekStory = {
  id: string;
  title: string;
  category: CaCategoryKey;
  date: string;
  gk: GkPart[] | null;
  /** The full story, rendered on the server. */
  body: React.ReactNode;
};

type View = "stories" | "gk";

const weekdayFmt = new Intl.DateTimeFormat("en-IN", { weekday: "short", timeZone: "UTC" });
const plural = (n: number) => `${n} ${n === 1 ? "story" : "stories"}`;

/** One week: its seven days (each filters the page), then the stories as headlines or only their Static GK lines. */
export function WeekDigest({ days, topics, stories }: { days: string[]; topics: CaCategoryKey[]; stories: WeekStory[] }) {
  const [day, setDay] = React.useState<string | null>(null);
  const [view, setView] = React.useState<View>("stories");
  const [open, setOpen] = React.useState<ReadonlySet<string>>(new Set());
  const [covered, setCovered] = React.useState(false);

  const ofDay = day ? stories.filter((s) => s.date === day) : stories;
  const shown = view === "gk" ? ofDay.filter((s) => s.gk) : ofDay;
  const groups = topics.map((c) => ({ topic: c, items: shown.filter((s) => s.category === c) })).filter((g) => g.items.length > 0);
  const hasGk = stories.some((s) => s.gk);
  const allOpen = shown.length > 0 && shown.every((s) => open.has(s.id));

  const toggle = (id: string) =>
    setOpen((now) => {
      const next = new Set(now);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  // From a Static GK line to the story it came from.
  const [goTo, setGoTo] = React.useState<string | null>(null);
  React.useEffect(() => {
    if (!goTo) return;
    const article = document.getElementById(`ca-${goTo}`);
    article?.scrollIntoView();
    article?.querySelector("button")?.focus({ preventScroll: true });
    setGoTo(null);
  }, [goTo]);
  const readStory = (id: string) => {
    setOpen((now) => new Set(now).add(id));
    setView("stories");
    setGoTo(id);
  };

  return (
    <>
      <section aria-label="Stories by day" className="mt-8 rounded-3xl bg-muted p-2 sm:p-5 print:hidden">
        <div className="grid grid-cols-7 gap-0.5 sm:gap-2">
          {days.map((d) => {
            const items = stories.filter((s) => s.date === d);
            const kerala = items.filter((s) => s.category === "kerala").length;
            const on = day === d;
            const weekday = weekdayFmt.format(new Date(`${d}T00:00:00Z`));
            return (
              <button
                key={d}
                type="button"
                disabled={items.length === 0}
                aria-pressed={on}
                aria-label={`${Number(d.slice(8))} ${weekday}, ${plural(items.length)}`}
                onClick={() => setDay(on ? null : d)}
                className={cn(
                  "flex min-w-0 flex-col items-center rounded-2xl px-0.5 py-3 transition-colors sm:py-4",
                  on ? "bg-background shadow-sm" : "enabled:hover:bg-background/60",
                  day && !on && "text-muted-foreground",
                )}
              >
                {/* One block per story, piled up from the bottom. */}
                <span className="flex min-h-16 w-[38px] flex-1 flex-wrap-reverse content-start gap-0.5 sm:min-h-24 sm:w-[60px] sm:gap-1" aria-hidden="true">
                  {items.map((s, i) => (
                    <span key={s.id} className={cn("size-2 rounded-[2px] sm:size-3 sm:rounded-[3px]", i < kerala ? "bg-primary" : "bg-primary/35")} />
                  ))}
                </span>
                <span className="mt-3 font-display text-2xl leading-none font-medium tracking-[-0.04em] tabular-nums sm:text-4xl">
                  {Number(d.slice(8))}
                </span>{" "}
                <span className="mt-1 text-xs sm:text-sm">{weekday}</span>
              </button>
            );
          })}
        </div>
        <p className="flex flex-wrap items-center gap-x-4 gap-y-1 px-2 pt-3 pb-1 text-sm text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-[2px] bg-primary" aria-hidden="true" /> Kerala
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-[2px] bg-primary/35" aria-hidden="true" /> Other topics
          </span>
          <span className="sm:ml-auto">Tap a day to see only its stories.</span>
        </p>
      </section>

      <div className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-x-14 gap-y-6 lg:grid-cols-[13rem_minmax(0,1fr)]">
        <nav aria-label="Topics this week" className="print:hidden lg:sticky lg:top-24 lg:self-start">
          <ul className="flex flex-wrap gap-x-5 gap-y-1 lg:block">
            {groups.map((g) => (
              <li key={g.topic}>
                <a href={`#${g.topic}`} className="flex items-center gap-2 py-1.5 font-medium hover:text-primary">
                  {CA_CATEGORY_LABELS[g.topic]}
                  <span className="font-normal text-muted-foreground tabular-nums lg:ml-auto">{g.items.length}</span>
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="max-w-3xl min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
            {hasGk && (
              <div role="group" aria-label="What to show" className="inline-flex rounded-xl bg-muted p-1">
                {(["stories", "gk"] as const).map((v) => (
                  <button
                    key={v}
                    type="button"
                    aria-pressed={view === v}
                    onClick={() => setView(v)}
                    className={cn(
                      "h-10 rounded-lg px-4 text-sm font-medium",
                      view === v ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {v === "stories" ? "Stories" : "Static GK"}
                  </button>
                ))}
              </div>
            )}
            {view === "stories" ? (
              <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(allOpen ? new Set() : new Set(shown.map((s) => s.id)))}>
                {allOpen ? "Close all stories" : "Open all stories"}
              </Button>
            ) : (
              <Button type="button" variant={covered ? "outline" : "soft"} size="sm" onClick={() => setCovered(!covered)}>
                {covered ? <Eye /> : <EyeOff />}
                {covered ? "Show the answers" : "Hide the answers"}
              </Button>
            )}
          </div>

          <p role="status" className="mt-3 text-sm text-muted-foreground print:hidden">
            {day ? formatCaWeekday(day) : "The whole week"}:{" "}
            {view === "gk"
              ? `${shown.length} fixed ${shown.length === 1 ? "fact" : "facts"} behind the news. ${covered ? "Tap a blank to check yourself." : "Exams often ask these."}`
              : `${plural(shown.length)}. Tap a headline to read it.`}
            {day && (
              <button type="button" onClick={() => setDay(null)} className="ml-2 font-medium text-primary underline underline-offset-4">
                Show the whole week
              </button>
            )}
          </p>

          <div className="mt-6 space-y-12">
            {groups.map((g) => (
              <section key={g.topic} id={g.topic} aria-labelledby={`${g.topic}-h`} className="scroll-mt-24">
                <h2 id={`${g.topic}-h`} className="text-2xl font-medium sm:text-3xl">
                  {CA_CATEGORY_LABELS[g.topic]}
                </h2>
                {view === "stories" ? (
                  <div className="mt-3 divide-y border-y">
                    {g.items.map((s) => (
                      <Story key={s.id} story={s} open={open.has(s.id)} onToggle={() => toggle(s.id)} />
                    ))}
                  </div>
                ) : (
                  <ul className="mt-3 divide-y border-y">
                    {g.items.map((s) => (
                      <li key={s.id} className="break-inside-avoid py-4">
                        <p className="text-lg leading-8 text-pretty">
                          {s.gk!.map((p, i) =>
                            !p.key ? p.text : covered ? <Blank key={i} text={p.text} /> : (
                              <strong key={i} className="font-semibold">{p.text}</strong>
                            ),
                          )}
                        </p>
                        <p className="mt-1 text-sm text-muted-foreground">
                          In the news:{" "}
                          <button
                            type="button"
                            onClick={() => readStory(s.id)}
                            className="text-left underline decoration-border underline-offset-4 hover:text-foreground hover:decoration-foreground"
                          >
                            {s.title}
                          </button>
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}

function Story({ story: s, open, onToggle }: { story: WeekStory; open: boolean; onToggle: () => void }) {
  return (
    <article id={`ca-${s.id}`} aria-labelledby={`ca-${s.id}-t`} className="scroll-mt-24 break-inside-avoid">
      <h3 className="font-display text-lg leading-snug font-medium tracking-[-0.01em]">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={`ca-${s.id}-b`}
          onClick={onToggle}
          className="flex w-full items-start justify-between gap-4 py-4 text-left hover:text-primary"
        >
          <span id={`ca-${s.id}-t`} className="text-pretty">{s.title}</span>
          <ChevronDown className={cn("mt-1 size-5 shrink-0 text-muted-foreground transition-transform print:hidden", open && "rotate-180")} aria-hidden="true" />
        </button>
      </h3>
      {/* Always in the page, so search engines read it and paper prints it. */}
      <div id={`ca-${s.id}-b`} className={cn("pb-5", !open && "hidden print:block")}>
        {s.body}
      </div>
    </article>
  );
}

/** A key fact covered up: the blank is as wide as the answer, and tapping it shows the answer. */
function Blank({ text }: { text: string }) {
  const [shown, setShown] = React.useState(false);
  const ref = React.useRef<HTMLElement>(null);
  React.useEffect(() => {
    if (shown) ref.current?.focus({ preventScroll: true });
  }, [shown]);
  if (shown) {
    return (
      <strong ref={ref} tabIndex={-1} className="font-semibold text-primary outline-none">
        {text}
      </strong>
    );
  }
  return (
    <button
      type="button"
      aria-label="Show the hidden answer"
      onClick={() => setShown(true)}
      className="min-w-12 rounded-md bg-primary-soft px-1 align-baseline leading-6 ring-1 ring-primary/40 ring-inset hover:bg-primary/25"
    >
      <span className="invisible" aria-hidden="true">{text}</span>
    </button>
  );
}
