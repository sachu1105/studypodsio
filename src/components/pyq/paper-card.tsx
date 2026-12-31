import Link from "next/link";
import {
  BarChart3,
  CheckCircle2,
  Clock,
  Eye,
  FileQuestion,
  Lock,
  PenLine,
  PlayCircle,
  Sparkles,
} from "lucide-react";
import { LookIcon } from "@/components/bundles/look-icon";
import { LOOK_BG, lookStyle, MESH_CHIP, PremiumMesh } from "@/components/bundles/premium-backdrop";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getBundleLook } from "@/lib/looks";
import { bundleScope, FREE_ANSWER_PREVIEW, type PaperSummary, type PaperYear } from "@/lib/pyq";
import { paperHref } from "@/lib/pyq-href";
import { cn, fmtNum } from "@/lib/utils";

export function PaperCard({ paper, owned }: { paper: PaperSummary; owned?: boolean }) {
  const objective = paper.type === "objective";
  const attemptHref = paperAttemptHref(paper);
  const locked = paper.access === "bundle" && !owned;
  const canAttempt = !locked && attemptHref && paper.questionCount > 0;
  const Icon = objective ? FileQuestion : PenLine;
  const premium = paper.access === "bundle";
  const body = (
    <>
      <div className="flex items-start gap-3.5">
        <span
          className={cn(
            "flex size-11 shrink-0 items-center justify-center rounded-xl",
            premium
              ? "bg-[#052616] text-[oklch(0.9_0.15_120)] shadow-[inset_0_1px_0_rgb(255_255_255/0.15)] dark:ring-1 dark:ring-white/15"
              : "bg-primary-soft text-primary",
          )}
        >
          <Icon className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
            <h3 className="text-lg leading-snug font-medium">{objective ? "Objective paper" : "Descriptive paper"}</h3>
            <AccessBadge paper={paper} owned={owned} />
          </div>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {objective ? "Multiple choice, as it was set" : "Written answers, as it was set"}
          </p>
        </div>
      </div>

      <dl className="mt-5 grid grid-cols-3 divide-x rounded-xl bg-muted/50 py-3 text-center">
        <Fact label="Questions" value={fmtNum(paper.questionCount)} />
        <Fact label="Minutes" value={fmtNum(paper.durationMinutes)} />
        <Fact label="Marks" value={fmtNum(paper.totalMarks)} />
      </dl>

      <p className="mt-4 text-sm leading-relaxed text-muted-foreground">{whatYouGet(paper, owned)}</p>
      {locked && (
        <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-sm" aria-label="Unlocking adds">
          {(objective ? ["Timed attempts", "Full answer key", "Explanations"] : ["Timed attempts", "Model answers"]).map(
            (f) => (
              <li key={f} className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="size-4 text-primary" aria-hidden="true" /> {f}
              </li>
            ),
          )}
        </ul>
      )}

      <div className="mt-5 space-y-2 sm:mt-auto sm:pt-5">
        {locked && paper.bundle ? (
          <Button
            asChild
            className="w-full bg-[#052616] text-white shadow-[0_10px_24px_-12px_rgb(5_38_22/0.8)] hover:bg-[#0b3a22] dark:bg-[oklch(0.9_0.15_120)] dark:text-[#052616] dark:hover:bg-[oklch(0.86_0.15_120)]"
          >
            <Link href={`/bundles/${paper.bundle.id}`}>
              <Lock />{" "}
              {paper.bundle.papers.length > 1
                ? `Unlock ${bundleScope(paper.bundle)} for ₹${paper.bundle.priceInr}`
                : `Unlock for ₹${paper.bundle.priceInr}`}
            </Link>
          </Button>
        ) : (
          canAttempt && (
            <Button asChild className="w-full">
              <Link href={attemptHref}>
                <PlayCircle /> Attempt now
              </Link>
            </Button>
          )
        )}
        <div className="flex gap-2">
          <Button asChild variant="outline" className="flex-1">
            <Link href={paperHref(paper)}>
              <Eye /> {objective ? "View questions" : "View paper"}
            </Link>
          </Button>
          {objective && (
            <Button asChild variant="outline" className="flex-1">
              <Link href={`${paperHref(paper)}/analysis`}>
                <BarChart3 /> Analysis
              </Link>
            </Button>
          )}
        </div>
      </div>
    </>
  );

  if (!premium)
    return (
      <article className="flex flex-col rounded-2xl border bg-card p-5 shadow-[0_1px_2px_rgb(0_0_0/0.04)] transition-colors hover:border-primary/35 sm:p-6">
        {body}
      </article>
    );
  // Premium: a full lime-tinted border (same weight on every side, never a side bar), a thin lime highlight along
  // the top edge and a soft lime wash in the corner, on the same calm card.
  return (
    <article className="relative isolate flex flex-col overflow-hidden rounded-2xl border border-[rgb(101_163_13/0.4)] bg-card p-5 shadow-[0_1px_2px_rgb(0_0_0/0.04),0_12px_28px_-16px_rgb(0_0_0/0.18)] transition-colors hover:border-[rgb(101_163_13/0.7)] sm:p-6 dark:border-[rgb(163_230_53/0.28)] dark:hover:border-[rgb(163_230_53/0.5)]">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-[rgb(132_204_22)] to-transparent"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -right-20 -z-10 size-64 rounded-full bg-[rgb(190_242_100/0.25)] blur-3xl dark:bg-[rgb(190_242_100/0.07)]"
      />
      {body}
    </article>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="px-2">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 text-lg font-medium tabular-nums">{value}</dd>
    </div>
  );
}

function AccessBadge({ paper, owned }: { paper: PaperSummary; owned?: boolean }) {
  if (paper.access === "free") return <Badge variant="success">Free</Badge>;
  if (owned)
    return (
      <Badge variant="success">
        <CheckCircle2 /> Unlocked
      </Badge>
    );
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#052616] px-2.5 py-0.5 text-xs font-medium text-white dark:ring-1 dark:ring-white/15">
      <Sparkles className="size-3 text-[oklch(0.9_0.15_120)]" aria-hidden="true" />
      Premium{paper.bundle ? ` · ₹${paper.bundle.priceInr}` : ""}
    </span>
  );
}

/** One plain sentence on what this paper gives the student right now, so the buttons need no guessing. */
function whatYouGet(paper: PaperSummary, owned?: boolean) {
  const objective = paper.type === "objective";
  const negative =
    objective && paper.negativeMark > 0 ? ` Wrong answers cost ${fmtNum(paper.negativeMark)} marks, as in the exam.` : "";
  if (paper.access === "free")
    return objective
      ? `Free. Attempt it against the clock, then check every answer.${negative}`
      : "Free. Read every question, then attempt it and write your own answers.";
  if (owned)
    return objective
      ? `Attempt it as often as you like, with every answer and explanation open.${negative}`
      : "Attempt it as often as you like, with model answers open.";
  return objective
    ? `Read every question free, with answers to the first ${FREE_ANSWER_PREVIEW}. One payment, no subscription, unlocks:`
    : "Read every question free. One payment, no subscription, unlocks:";
}

function paperAttemptHref(paper: PaperSummary) {
  if (paper.type === "objective") return paper.testId ? `/tests/${paper.testId}` : null;
  return `/descriptive/paper/${paper.id}`;
}

function Missing({ label }: { label: string }) {
  return (
    <div className="flex min-h-40 flex-col items-center justify-center gap-1 rounded-2xl border border-dashed bg-muted/30 p-5 text-center text-sm text-muted-foreground">
      <span className="font-medium text-foreground">{label}</span>
      Being added. Check back soon.
    </div>
  );
}

/** A year whose objective and descriptive papers are sold together: one bundle, one price. */
function isPackYear(y: PaperYear): y is PaperYear & { objective: PaperSummary; descriptive: PaperSummary } {
  return Boolean(
    y.objective?.bundle &&
      y.descriptive?.bundle &&
      y.objective.access === "bundle" &&
      y.descriptive.access === "bundle" &&
      y.objective.bundle.id === y.descriptive.bundle.id,
  );
}

const WHITE_BUTTON =
  "rounded-full bg-white px-4 text-[oklch(0.22_0.04_165)] shadow-lg shadow-black/20 hover:bg-white/90";
const CHIP = "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium";

/**
 * Both papers of a year in one bundle: a single premium panel with the papers inside it and the price and
 * "Unlock" button once, at the foot, so it never reads as two purchases.
 */
async function PaperPack({
  objective,
  descriptive,
  owned,
}: {
  objective: PaperSummary;
  descriptive: PaperSummary;
  owned: boolean;
}) {
  const bundle = objective.bundle!;
  const scope = bundleScope(bundle);
  const look = await getBundleLook(bundle.id);
  const save =
    bundle.compareAtInr && bundle.compareAtInr > bundle.priceInr
      ? Math.round(((bundle.compareAtInr - bundle.priceInr) / bundle.compareAtInr) * 100)
      : 0;
  const unlockLabel =
    bundle.papers.length === 2 ? "Unlock both" : bundle.papers.length > 2 ? `Unlock all ${bundle.papers.length}` : "Unlock";
  return (
    <div className="rounded-2xl bg-[linear-gradient(200deg,var(--look-accent),transparent_60%,var(--look-dark))] p-px shadow-[0_1px_2px_rgb(0_0_0/0.06),0_10px_28px_-12px_rgb(0_0_0/0.3)]" style={lookStyle(look.color)}>
      <div className={cn("relative isolate overflow-hidden rounded-[calc(1rem-1px)] p-4 text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.18)] sm:p-6", LOOK_BG)}>
        <PremiumMesh color={look.color} animation={look.animation} />
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-lg leading-snug font-semibold sm:text-xl">
              {owned ? `You own ${scope}` : look.headline || "Two papers, one price"}
            </h3>
            <p className="mt-1 max-w-xl text-sm text-white/80">
              {owned
                ? "Attempt them as timed tests as often as you like, with every answer and model answer open."
                : `One payment unlocks ${scope}: timed attempts, every answer and explanation, and model answers for the writing.`}
            </p>
          </div>
          <span className={cn(CHIP, MESH_CHIP, "shrink-0")}>
            {owned ? (
              <>
                <CheckCircle2 className="size-3.5 text-[var(--look-accent,oklch(0.9_0.15_120))]" aria-hidden="true" /> Unlocked
              </>
            ) : (
              <>
                <LookIcon name={look.icon} className="size-3.5 text-[var(--look-accent,oklch(0.9_0.15_120))]" /> {look.label || "Premium pack"}
              </>
            )}
          </span>
        </div>

        <ul className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-3 md:grid-cols-2" aria-label="Papers in this pack">
          <PackPaper paper={objective} owned={owned} />
          <PackPaper paper={descriptive} owned={owned} />
        </ul>

        {!owned && (
          <div className="mt-5 flex flex-col gap-3 border-t border-white/15 pt-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                <span className="text-2xl font-semibold tabular-nums">₹{bundle.priceInr}</span>
                {save > 0 && (
                  <>
                    <s className="text-sm text-white/65 tabular-nums">₹{bundle.compareAtInr}</s>
                    <span className={cn(CHIP, MESH_CHIP, "py-0.5")}>Save {save}%</span>
                  </>
                )}
                {look.offer && <span className={cn(CHIP, MESH_CHIP, "py-0.5")}>{look.offer}</span>}
              </p>
              <p className="mt-0.5 text-sm text-white/75">
                For {scope} together. Pay once; no subscription.
              </p>
            </div>
            <Button asChild size="lg" className={cn(WHITE_BUTTON, "w-full sm:w-auto")}>
              <Link href={`/bundles/${bundle.id}`}>
                <Lock /> {unlockLabel} for ₹{bundle.priceInr}
              </Link>
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

/** One paper inside a pack: no price of its own, just what it is and how to open it. */
function PackPaper({ paper, owned }: { paper: PaperSummary; owned: boolean }) {
  const objective = paper.type === "objective";
  const attemptHref = paperAttemptHref(paper);
  return (
    <li className="flex flex-col rounded-xl bg-[var(--look-dark,#052616)]/50 p-4 ring-1 ring-white/15 backdrop-blur-md">
      <div className="flex items-start justify-between gap-2">
        <h4 className="leading-snug font-semibold">{objective ? "Objective test" : "Descriptive test"}</h4>
        {!owned && (
          <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-white/75">
            <CheckCircle2 className="size-3.5 text-[var(--look-accent,oklch(0.9_0.15_120))]" aria-hidden="true" /> Included
          </span>
        )}
      </div>
      <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-white/80">
        <span className="inline-flex items-center gap-1.5">
          {objective ? (
            <FileQuestion className="size-4" aria-hidden="true" />
          ) : (
            <PenLine className="size-4" aria-hidden="true" />
          )}
          {paper.questionCount} questions
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Clock className="size-4" aria-hidden="true" /> {paper.durationMinutes} min
        </span>
        <span>{fmtNum(paper.totalMarks)} marks</span>
        {objective && paper.negativeMark > 0 && <span>−{fmtNum(paper.negativeMark)} per wrong</span>}
      </p>
      <div className="mt-4 flex flex-wrap gap-2 sm:mt-auto sm:pt-4">
        {owned && attemptHref && paper.questionCount > 0 && (
          <Button asChild size="sm" className={WHITE_BUTTON}>
            <Link href={attemptHref}>
              <PlayCircle /> Attempt
            </Link>
          </Button>
        )}
        <Button
          asChild
          size="sm"
          variant="ghost"
          className={cn("rounded-full text-white hover:bg-white/15 hover:text-white", MESH_CHIP)}
        >
          <Link href={paperHref(paper)}>
            <Eye /> {objective ? "View questions" : "View paper"}
          </Link>
        </Button>
        {objective && (
          <Button
            asChild
            size="sm"
            variant="ghost"
            className="rounded-full text-white/85 hover:bg-white/10 hover:text-white"
          >
            <Link href={`${paperHref(paper)}/analysis`}>
              <BarChart3 /> Analysis
            </Link>
          </Button>
        )}
      </div>
    </li>
  );
}

function yearNote(y: PaperYear) {
  const papers = [y.objective, y.descriptive].filter((p): p is PaperSummary => Boolean(p));
  const free = papers.filter((p) => p.access === "free").length;
  const total = `${papers.length} ${papers.length === 1 ? "paper" : "papers"}`;
  return free === 0 ? total : free === papers.length ? `${total}, all free` : `${total}, ${free} free`;
}

export function PaperYearList({
  years,
  className,
  ownedBundles,
}: {
  years: PaperYear[];
  className?: string;
  /** The student's bundles, when known (signed-in pages), so bought papers show "Unlocked". */
  ownedBundles?: Set<string>;
}) {
  const owned = (p: PaperSummary) => Boolean(p.bundle && ownedBundles?.has(p.bundle.id));
  return (
    <div className={cn("space-y-12", className)}>
      {years.map((y) => (
        <section key={y.year} aria-labelledby={`y-${y.year}`}>
          <div className="mb-4 flex items-baseline justify-between gap-3 border-b pb-3">
            <h2 id={`y-${y.year}`} className="text-2xl font-medium tabular-nums">
              {y.year}
            </h2>
            <p className="text-sm text-muted-foreground">{yearNote(y)}</p>
          </div>
          {isPackYear(y) ? (
            <PaperPack objective={y.objective} descriptive={y.descriptive} owned={owned(y.objective)} />
          ) : (
            <div className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
              {y.objective ? (
                <PaperCard paper={y.objective} owned={owned(y.objective)} />
              ) : (
                <Missing label="Objective paper" />
              )}
              {y.descriptive ? (
                <PaperCard paper={y.descriptive} owned={owned(y.descriptive)} />
              ) : (
                <Missing label="Descriptive paper" />
              )}
            </div>
          )}
        </section>
      ))}
    </div>
  );
}
