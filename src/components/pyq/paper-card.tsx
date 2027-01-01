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
import type { PaperStatus } from "@/lib/pyq-progress";
import { cn, fmtNum } from "@/lib/utils";

/** What the student can do next with a paper: go back to an open attempt, start, or start again. */
function attemptAction(paper: PaperSummary, status?: PaperStatus) {
  const href = paperAttemptHref(paper);
  if (!href || paper.questionCount === 0) return null;
  if (status?.open) return { href: `${href}/attempt`, label: "Resume" };
  return { href, label: status?.attempts ? "Try again" : "Attempt" };
}

/** One paper as a row in its year: what it is, how the student did, and what they can open. */
function PaperRow({
  paper,
  owned,
  status,
  next,
  showFree,
}: {
  paper: PaperSummary;
  owned: boolean;
  status?: PaperStatus;
  /** The one paper on the page with the solid button. */
  next: boolean;
  /** Only when some papers are paid: otherwise the page says once that all are free. */
  showFree: boolean;
}) {
  const objective = paper.type === "objective";
  const locked = paper.access === "bundle" && !owned;
  const action = locked ? null : attemptAction(paper, status);
  const Icon = objective ? FileQuestion : PenLine;
  const name = `the ${paper.year} ${paper.type} paper`;
  const button = "h-11 flex-1 px-3 sm:h-10 sm:flex-none sm:px-4 sm:text-sm";
  return (
    <li className="flex flex-col gap-4 p-4 sm:p-5 xl:flex-row xl:items-center">
      <div className="flex min-w-0 flex-1 items-start gap-3.5">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary">
          <Icon className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <h3 className="text-lg leading-snug font-medium">{objective ? "Objective" : "Descriptive"}</h3>
            {(showFree || paper.access === "bundle") && <AccessBadge paper={paper} owned={owned} />}
          </div>
          <ul className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-sm text-muted-foreground tabular-nums" aria-label="Paper format">
            <li>{fmtNum(paper.questionCount)} questions</li>
            <li>{fmtNum(paper.durationMinutes)} min</li>
            <li>{fmtNum(paper.totalMarks)} marks</li>
            {objective && paper.negativeMark > 0 && <li>−{fmtNum(paper.negativeMark)} per wrong answer</li>}
          </ul>
          {locked && (
            <p className="mt-1.5 text-sm text-muted-foreground">
              {objective
                ? `Questions are free to read, with answers to the first ${FREE_ANSWER_PREVIEW}. Unlocking adds timed attempts and the full answer key.`
                : "Questions are free to read. Unlocking adds timed attempts and model answers."}
            </p>
          )}
          {status && !locked && (status.open || status.attempts > 0) && <StatusLine paper={paper} status={status} />}
        </div>
      </div>

      <div className="flex flex-wrap gap-2 xl:shrink-0 xl:flex-nowrap">
        {locked && paper.bundle && (
          <Button
            asChild
            className="h-11 w-full bg-[#052616] px-4 text-white hover:bg-[#0b3a22] sm:h-10 sm:w-auto sm:text-sm dark:bg-[oklch(0.9_0.15_120)] dark:text-[#052616] dark:hover:bg-[oklch(0.86_0.15_120)]"
          >
            <Link href={`/bundles/${paper.bundle.id}`}>
              <Lock />{" "}
              {paper.bundle.papers.length > 1
                ? `Unlock ${bundleScope(paper.bundle)} for ₹${paper.bundle.priceInr}`
                : `Unlock for ₹${paper.bundle.priceInr}`}
            </Link>
          </Button>
        )}
        {action && (
          <Button asChild variant={next ? "primary" : "soft"} className={button}>
            <Link href={action.href}>
              {action.label} <span className="sr-only">{name}</span>
            </Link>
          </Button>
        )}
        <Button asChild variant="outline" className={button}>
          <Link href={paperHref(paper)}>
            Questions <span className="sr-only">of {name}</span>
          </Link>
        </Button>
        {objective && (
          <Button asChild variant="outline" className={button}>
            <Link href={`${paperHref(paper)}/analysis`}>
              Analysis <span className="sr-only">of {name}</span>
            </Link>
          </Button>
        )}
      </div>
    </li>
  );
}

function StatusLine({ paper, status }: { paper: PaperSummary; status: PaperStatus }) {
  const times = status.attempts === 1 ? "1 attempt" : `${status.attempts} attempts`;
  return (
    <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
      {status.open && <span className="font-medium text-review-soft-foreground">In progress</span>}
      {status.best ? (
        <span className="inline-flex items-center gap-1.5 font-medium text-primary-soft-foreground tabular-nums">
          <CheckCircle2 className="size-4 text-primary" aria-hidden="true" /> Best {fmtNum(status.best.score)} of {fmtNum(status.best.max)}
        </span>
      ) : (
        status.attempts > 0 && (
          <span className="inline-flex items-center gap-1.5 font-medium text-primary-soft-foreground">
            <CheckCircle2 className="size-4 text-primary" aria-hidden="true" /> Done
          </span>
        )
      )}
      {status.lastId && (
        <Link
          href={`${paper.type === "objective" ? "/results" : "/descriptive/results"}/${status.lastId}`}
          className="text-muted-foreground underline underline-offset-4 hover:text-foreground"
        >
          {status.best ? "Last result" : "See your answers"}
          <span className="sr-only">
            {" "}
            of the {paper.year} {paper.type} paper
          </span>
        </Link>
      )}
      {status.attempts > 1 && <span className="text-muted-foreground">{times}</span>}
    </p>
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
      Premium
    </span>
  );
}

function paperAttemptHref(paper: PaperSummary) {
  if (paper.type === "objective") return paper.testId ? `/tests/${paper.testId}` : null;
  return `/descriptive/paper/${paper.id}`;
}

function Missing({ type }: { type: PaperSummary["type"] }) {
  return (
    <li className="p-4 text-sm text-muted-foreground sm:p-5">
      <span className="font-medium text-foreground">{type === "objective" ? "Objective" : "Descriptive"}:</span> being added.
    </li>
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

const dayMonth = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });

/** The paper to do next: an open attempt first, then the newest objective paper not done yet, then any other. */
export function nextPaper(years: PaperYear[], statuses: Map<string, PaperStatus>, canOpen: (p: PaperSummary) => boolean): PaperSummary | null {
  const ready = years.flatMap((y) => [y.objective, y.descriptive]).filter((p): p is PaperSummary => Boolean(p && canOpen(p) && attemptAction(p)));
  const fresh = ready.filter((p) => !statuses.get(p.id)?.attempts);
  return ready.find((p) => statuses.get(p.id)?.open) ?? fresh.find((p) => p.type === "objective") ?? fresh[0] ?? null;
}

/** Every year as one card with its papers as rows, so the whole list can be taken in without much scrolling. */
export function PaperYearList({
  years,
  ownedBundles,
  statuses,
}: {
  years: PaperYear[];
  /** The student's bundles, so bought papers show "Unlocked". Empty for visitors. */
  ownedBundles: Set<string>;
  statuses: Map<string, PaperStatus>;
}) {
  const owned = (p: PaperSummary) => Boolean(p.bundle && ownedBundles.has(p.bundle.id));
  const next = nextPaper(years, statuses, (p) => p.access === "free" || owned(p));
  const showFree = years.some((y) => y.objective?.access === "bundle" || y.descriptive?.access === "bundle");
  return (
    <div className="space-y-5">
      {years.map((y) => {
        const held = y.objective?.examDate ?? y.descriptive?.examDate;
        const heading = (
          <div className="flex items-baseline gap-x-3 md:flex-col">
            <h2 id={`y-${y.year}`} className="text-2xl font-medium tabular-nums">
              {y.year}
            </h2>
            {held && <p className="text-sm text-muted-foreground">Held {dayMonth.format(new Date(`${held}T00:00:00Z`))}</p>}
          </div>
        );
        if (isPackYear(y))
          return (
            <section key={y.year} aria-labelledby={`y-${y.year}`}>
              <div className="mb-3 pt-3">{heading}</div>
              <PaperPack objective={y.objective} descriptive={y.descriptive} owned={owned(y.objective)} />
            </section>
          );
        return (
          <section key={y.year} aria-labelledby={`y-${y.year}`} className="overflow-hidden rounded-2xl border bg-card md:grid md:grid-cols-[8.5rem_minmax(0,1fr)]">
            <div className="border-b bg-subtle px-4 py-3 sm:px-5 md:border-r md:border-b-0 md:py-6">{heading}</div>
            <ul className="divide-y">
              {(["objective", "descriptive"] as const).map((type) => {
                const p = y[type];
                return p ? (
                  <PaperRow key={type} paper={p} owned={owned(p)} status={statuses.get(p.id)} next={p === next} showFree={showFree} />
                ) : (
                  <Missing key={type} type={type} />
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

/** At the top of the page when a test was left halfway: one tap back into it. */
export function ResumePaper({ paper, status }: { paper: PaperSummary; status: PaperStatus }) {
  const action = attemptAction(paper, status);
  if (!status.open || !action) return null;
  return (
    <section aria-label="Unfinished paper" className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-2xl bg-primary-soft p-4 text-primary-soft-foreground sm:px-5">
      <p>
        <span className="font-medium">
          You left the {paper.year} {paper.type} paper halfway.
        </span>{" "}
        {status.open.minutesLeft <= paper.durationMinutes ? `${status.open.minutesLeft} min left on the clock.` : "Your answers are saved."}
      </p>
      <Button asChild className="max-sm:w-full">
        <Link href={action.href}>
          <PlayCircle /> Resume
        </Link>
      </Button>
    </section>
  );
}
