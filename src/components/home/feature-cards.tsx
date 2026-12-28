import Link from "next/link";
import { ArrowRight, Check, Flag, X } from "lucide-react";
import { cn } from "@/lib/utils";

/*
 * Expanding feature cards. On md+ the three cards share one row; the hovered (or keyboard-focused) card grows and
 * the others shrink, with flex-grow animated. Each card's scene is wider than a collapsed card, so it is cropped on
 * the right until the card opens up. Practice starts open. Phones get one row to swipe,
 * so the cards add one card of height, not three.
 */

function NotesScene() {
  return (
    <div className="w-[30rem] rounded-2xl border bg-card p-5 shadow-xl shadow-black/5">
      <div className="flex items-center justify-between">
        <span className="rounded-full bg-primary-soft px-2.5 py-0.5 text-xs font-semibold text-primary-soft-foreground">
          2.1 · The Constitution of India
        </span>
        <span className="text-xs text-muted-foreground">4 min read</span>
      </div>
      <p className="mt-4 font-display text-lg font-semibold">Fundamental Rights</p>
      <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
        Part III (Articles 12–35) lists the rights every citizen can enforce in court.{" "}
        <mark className="rounded bg-review-soft px-1 text-review-soft-foreground">Article 14</mark>{" "}
        guarantees equality before law.
      </p>
      <ul className="mt-4 space-y-2 text-sm">
        {[
          ["Making of the Constitution", true],
          ["Important parts", true],
          ["Amendments that come up often", false],
        ].map(([label, done]) => (
          <li key={String(label)} className="flex items-center gap-2.5">
            <span
              className={cn(
                "grid size-5 place-items-center rounded-full border",
                done ? "border-success bg-success text-white dark:text-background" : "bg-card",
              )}
            >
              {done && <Check className="size-3" strokeWidth={3} />}
            </span>
            <span className={done ? "text-muted-foreground" : ""}>{label}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function PracticeScene() {
  const options = [
    { k: "A", t: "Article 19", s: "wrong" },
    { k: "B", t: "Article 14", s: "correct" },
    { k: "C", t: "Article 21", s: "idle" },
    { k: "D", t: "Article 32", s: "idle" },
  ] as const;
  return (
    <div className="w-[30rem] rounded-2xl border bg-card p-5 shadow-xl shadow-black/5">
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>Question 3 of 18</span>
        <span className="tabular-nums">2 correct · 1 wrong</span>
      </div>
      <p className="mt-3 font-medium">Which Article guarantees equality before law?</p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        {options.map((o) => (
          <div
            key={o.k}
            className={cn(
              "flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-sm",
              o.s === "correct" && "border-success bg-success-soft text-success-soft-foreground",
              o.s === "wrong" && "border-danger bg-danger-soft text-danger-soft-foreground",
              o.s === "idle" && "opacity-60",
            )}
          >
            <span
              className={cn(
                "grid size-6 shrink-0 place-items-center rounded-full border text-xs font-semibold",
                o.s === "correct" && "border-success bg-success text-white dark:text-background",
                o.s === "wrong" && "border-danger bg-danger text-white dark:text-background",
              )}
            >
              {o.s === "correct" ? (
                <Check className="size-3.5" strokeWidth={3} />
              ) : o.s === "wrong" ? (
                <X className="size-3.5" strokeWidth={3} />
              ) : (
                o.k
              )}
            </span>
            {o.t}
          </div>
        ))}
      </div>
      <p className="mt-3 rounded-xl bg-success-soft px-3 py-2 text-xs leading-relaxed text-success-soft-foreground">
        <span className="font-semibold">Article 14:</span> equality before law and equal protection
        of the laws.
      </p>
    </div>
  );
}

function MockScene() {
  // 15 palette cells: a = answered, r = marked for review, c = current, blank = not answered.
  const cells = "aaraaacaa r a  ".split("");
  return (
    <div className="w-[30rem] rounded-2xl border border-white/10 bg-white/[0.06] p-5 shadow-xl shadow-black/20 backdrop-blur">
      <div className="flex items-center gap-4">
        <div className="relative size-16 shrink-0">
          <svg viewBox="0 0 64 64" className="size-16 -rotate-90" aria-hidden="true">
            <circle
              cx="32"
              cy="32"
              r="27"
              fill="none"
              strokeWidth="5"
              className="stroke-white/15"
            />
            <circle
              cx="32"
              cy="32"
              r="27"
              fill="none"
              strokeWidth="5"
              strokeLinecap="round"
              pathLength={100}
              strokeDasharray="100"
              className="animate-[countdown_40s_linear_infinite] stroke-[oklch(0.8_0.14_163)] motion-reduce:animate-none motion-reduce:[stroke-dashoffset:30]"
            />
          </svg>
          <span className="absolute inset-0 grid place-items-center font-display text-sm font-semibold tabular-nums">
            14:32
          </span>
        </div>
        <div>
          <p className="font-semibold">2022 objective paper</p>
          <p className="text-sm text-white/70">10 answered · 2 for review · 3 left</p>
        </div>
      </div>
      <div className="mt-5 grid grid-cols-8 gap-1.5">
        {cells.map((c, i) => (
          <span
            key={i}
            className={cn(
              "relative grid aspect-square place-items-center rounded-md border text-[0.6875rem] font-semibold tabular-nums",
              c === "a" &&
                "border-transparent bg-[oklch(0.76_0.15_148)] text-[oklch(0.2_0.04_160)]",
              c === "r" &&
                "border-[oklch(0.78_0.14_70)] bg-[oklch(0.78_0.14_70/0.2)] text-[oklch(0.88_0.09_75)]",
              c === "c" &&
                "border-white bg-white text-[oklch(0.2_0.04_160)] motion-safe:animate-pulse",
              c === " " && "border-white/20 text-white/60",
            )}
          >
            {i + 1}
            {c === "r" && <Flag className="absolute -top-1 -right-1 size-2.5" />}
          </span>
        ))}
        <span className="col-span-1 grid aspect-square place-items-center rounded-md bg-[oklch(0.8_0.14_163)] text-[0.625rem] font-semibold text-[oklch(0.2_0.04_160)]">
          Submit
        </span>
      </div>
    </div>
  );
}

function AnalysisScene() {
  const rows = [
    ["The Constitution of India", 14],
    ["Kerala history", 11],
    ["Grammar and usage", 9],
    ["Arithmetic", 7],
  ] as const;
  return (
    <div className="w-[30rem] rounded-2xl border bg-card p-5 shadow-xl shadow-black/5">
      <div className="flex items-center justify-between">
        <span className="rounded-full bg-primary-soft px-2.5 py-0.5 text-xs font-semibold text-primary-soft-foreground">
          Topic-wise analysis
        </span>
        <span className="text-xs text-muted-foreground">Questions asked</span>
      </div>
      <ul className="mt-4 space-y-3 text-sm">
        {rows.map(([label, n]) => (
          <li key={label}>
            <div className="flex justify-between gap-3">
              <span>{label}</span>
              <span className="font-semibold tabular-nums">{n}</span>
            </div>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-primary"
                style={{ width: `${(n / 14) * 100}%` }}
              />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

type Card = {
  title: string;
  body: string;
  cta: string;
  href: string;
  tone: string;
  bodyTone: string;
  ctaTone: string;
  scene: React.ReactNode;
  open?: boolean;
};

/** The cards while topic notes and quick checks are switched off: only what students can use today. */
const PAPER_CARDS: Card[] = [
  {
    title: "Real past papers, in full",
    body: "Attempt a Kerala High Court Assistant paper exactly as it was set, against the clock, then review every answer.",
    cta: "See the papers",
    href: "/pyq",
    tone: "bg-[oklch(0.25_0.035_168)] text-white dark:bg-[oklch(0.27_0.045_165)]",
    bodyTone: "text-white/75",
    ctaTone: "text-[oklch(0.84_0.13_163)]",
    scene: <MockScene />,
  },
  {
    title: "Practice mode, answer by answer",
    body: "Go through a past paper one question at a time and see the right answer and the explanation straight away.",
    cta: "Pick a paper",
    href: "/pyq",
    tone: "bg-review-soft text-foreground",
    bodyTone: "text-muted-foreground",
    ctaTone: "text-primary",
    scene: <PracticeScene />,
    open: true,
  },
  {
    title: "What comes up most",
    body: "See which topics past papers ask about again and again, so you know where to spend your time.",
    cta: "See the analysis",
    href: "/pyq/analysis",
    tone: "bg-primary-soft text-foreground",
    bodyTone: "text-muted-foreground",
    ctaTone: "text-primary",
    scene: <AnalysisScene />,
  },
];

export function FeatureCards({
  syllabusHref,
  studyNotes,
}: {
  syllabusHref: string;
  studyNotes: boolean;
}) {
  const cards: Card[] = studyNotes ? [...NOTES_CARDS(syllabusHref)] : PAPER_CARDS;
  return <CardRow cards={cards} />;
}

const NOTES_CARDS = (syllabusHref: string): Card[] => [
  {
    title: "A guide for every topic",
    body: "What each topic covers, how to study it and what the exam asks. Read on your phone and tick it off when done.",
    cta: "Browse the syllabus",
    href: syllabusHref,
    tone: "bg-primary-soft text-foreground",
    bodyTone: "text-muted-foreground",
    ctaTone: "text-primary",
    scene: <NotesScene />,
  },
  {
    title: "A quick check on each topic",
    body: "Five questions at the end of every topic, with the explanation straight away, so you know it stuck.",
    cta: "Pick a topic",
    href: syllabusHref,
    tone: "bg-review-soft text-foreground",
    bodyTone: "text-muted-foreground",
    ctaTone: "text-primary",
    scene: <PracticeScene />,
    open: true,
  },
  {
    title: "Previous year papers",
    body: "Attempt a real past paper in full, against the clock, then review every answer. Descriptive papers too.",
    cta: "See the papers",
    href: "/pyq",
    tone: "bg-[oklch(0.25_0.035_168)] text-white dark:bg-[oklch(0.27_0.045_165)]",
    bodyTone: "text-white/75",
    ctaTone: "text-[oklch(0.84_0.13_163)]",
    scene: <MockScene />,
  },
];

function CardRow({ cards }: { cards: Card[] }) {
  return (
    <ul className="group/cards -mx-4 mt-6 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 [scrollbar-width:none] sm:mt-12 md:mx-0 md:h-[27rem] md:overflow-visible md:px-0">
      {cards.map((c) => (
        <li
          key={c.title}
          className={cn(
            "w-[85%] max-w-sm shrink-0 snap-start md:w-auto md:max-w-none md:shrink md:min-w-0 md:basis-0 md:transition-[flex-grow] md:duration-500 md:ease-[cubic-bezier(0.2,0.8,0.2,1)] md:motion-reduce:transition-none",
            // Hover or keyboard focus opens a card; the default-open card closes while another one is open.
            c.open
              ? "md:grow-[1.9] md:group-focus-within/cards:grow md:group-hover/cards:grow"
              : "md:grow",
            "md:focus-within:grow-[1.9]! md:hover:grow-[1.9]!",
          )}
        >
          <Link
            href={c.href}
            className={cn(
              "group/card relative flex h-full flex-col overflow-hidden rounded-[1.75rem] px-6 pt-6 outline-offset-4 sm:px-7 sm:pt-7",
              c.tone,
            )}
          >
            <div className="w-[19rem] max-w-full">
              <h3 className="text-xl font-semibold tracking-[-0.015em]">{c.title}</h3>
              <p className={cn("mt-2 text-[0.9375rem] leading-relaxed", c.bodyTone)}>{c.body}</p>
              <span
                className={cn(
                  "mt-4 inline-flex items-center gap-1.5 text-sm font-semibold",
                  c.ctaTone,
                )}
              >
                {c.cta}
                <ArrowRight
                  className="size-4 transition-transform group-hover/card:translate-x-1"
                  aria-hidden="true"
                />
              </span>
            </div>

            {/* The scene runs past the card's right and bottom edges; the card's rounded overflow crops it. */}
            <div aria-hidden="true" className="relative mt-6 h-52 shrink-0 md:h-auto md:flex-1">
              <div className="absolute top-0 left-0 origin-top-left transition-transform duration-500 ease-[cubic-bezier(0.2,0.8,0.2,1)] group-hover/card:-translate-y-1.5 group-hover/card:scale-[1.02] motion-reduce:transition-none">
                {c.scene}
              </div>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}
