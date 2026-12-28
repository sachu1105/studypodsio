import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { parseKeyDates, splitKeyDates } from "@/components/content/key-dates";
import { PaperMap, type MapTopic } from "@/components/home/paper-map";
import { Button } from "@/components/ui/button";
import { CA_CATEGORY_LABELS, formatCaWeekday } from "@/lib/ca/constants";
import { getCaHomeWidget } from "@/lib/ca/queries";
import { getSiteSettings } from "@/lib/content";
import { getPyqPaper, type PaperSummary } from "@/lib/pyq";
import { paperHref } from "@/lib/pyq-href";
import { clipText, cn, fmtNum } from "@/lib/utils";

const TOPICS_SHOWN = 5;

/**
 * "How to prepare": the order to study in, each step shown with the real thing it leads to. A step with nothing
 * behind it yet (no published paper) is left out, so no button leads to an empty page.
 */
export async function Prepare({
  papers,
  examPath,
  syllabus,
}: {
  papers: PaperSummary[];
  examPath: string | null;
  /** Objective topics with how many practice questions each has: step 1 while there is no paper to count from. */
  syllabus: { title: string; href: string; questionCount: number }[];
}) {
  const newest = [...papers].sort((a, b) => b.year - a.year);
  const latest = newest.find((p) => p.type === "objective");
  // Step 2 can also be a descriptive paper, if that is all there is.
  const attempt = latest ?? newest[0];
  const [paper, news, settings] = await Promise.all([
    latest ? getPyqPaper(latest.id) : null,
    getCaHomeWidget(),
    getSiteSettings(),
  ]);

  const questions = paper?.questions ?? [];
  const byTopic = new Map<string, MapTopic>();
  for (const { topic } of questions) {
    const t = byTopic.get(topic.slug) ?? {
      slug: topic.slug,
      title: topic.title,
      count: 0,
      href: examPath && topic.isPublished ? `${examPath}/${topic.slug}` : null,
    };
    t.count++;
    byTopic.set(topic.slug, t);
  }
  const topics = [...byTopic.values()].sort((a, b) => b.count - a.count);
  const practice = syllabus
    .filter((t) => t.questionCount > 0)
    .sort((a, b) => b.questionCount - a.questionCount)
    .slice(0, TOPICS_SHOWN);
  const steps = attempt ? 3 : 2;
  const [lead, ...more] = news.items;
  const dates = parseKeyDates(splitKeyDates(settings.keyDatesMd).summary);
  const nextDate = dates?.findIndex((d) => d.pending) ?? -1;

  return (
    <section aria-labelledby="steps-heading" className="container-page pt-14 sm:pt-24">
      <h2 id="steps-heading" className="text-3xl font-semibold tracking-[-0.03em] sm:text-4xl">
        How to prepare, in {steps} steps
      </h2>

      <ol className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-x-14 gap-y-12 sm:mt-12 sm:gap-y-16 lg:grid-cols-12">
        <li className="lg:col-span-12">
          {paper && topics.length > 0 ? (
            <PaperMap
              questions={questions.map((q) => q.topic.slug)}
              topics={topics.slice(0, TOPICS_SHOWN)}
              year={paper.year}
            >
              <StepTitle n={1}>Practise what gets asked</StepTitle>
              <p className="mt-2 text-muted-foreground">
                These topics took the most questions in the {paper.year} paper. Choose one to see
                its share.
              </p>
            </PaperMap>
          ) : (
            <>
              <StepTitle n={1}>Practise a topic</StepTitle>
              <p className="mt-2 text-muted-foreground">
                Work through the syllabus one topic at a time.
              </p>
              {practice.length > 0 && (
                <ul className="mt-4 grid gap-x-14 sm:grid-cols-2">
                  {practice.map((t) => (
                    <li key={t.href} className="-mx-3">
                      <Link
                        href={t.href}
                        className="flex min-h-11 items-center justify-between gap-4 rounded-lg px-3 transition-colors hover:bg-primary-soft hover:text-primary-soft-foreground"
                      >
                        <span className="min-w-0 truncate">{t.title}</span>
                        <span className="shrink-0 text-sm text-muted-foreground tabular-nums">
                          {t.questionCount} {t.questionCount === 1 ? "question" : "questions"}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
          {(examPath || paper) && (
            <TextLink href={examPath ?? "/pyq/analysis"} className="mt-2">
              {examPath ? "See the full syllabus" : "See the topic analysis"}
            </TextLink>
          )}
        </li>

        {attempt && (
          <li className="flex flex-col rounded-[2rem] bg-primary p-6 text-primary-foreground sm:p-8 lg:col-span-5">
            <StepTitle n={2} inverse>
              Attempt a real paper
            </StepTitle>
            <p className="mt-6 font-display text-[5rem] leading-none font-semibold tracking-[-0.05em] tabular-nums sm:mt-auto sm:pt-10 sm:text-[7rem]">
              {attempt.durationMinutes}:00
            </p>
            <p className="mt-4 max-w-sm">
              {attempt.questionCount} questions in {attempt.durationMinutes} minutes.
              {attempt.type === "objective" &&
                attempt.negativeMark > 0 &&
                ` A wrong answer costs ${fmtNum(attempt.negativeMark)} marks, as it did on the day.`}
            </p>
            <Button
              asChild
              size="lg"
              className="mt-6 self-start bg-primary-foreground text-primary hover:bg-primary-foreground/90 dark:text-primary"
            >
              <Link href={paperHref(attempt)}>
                Open the {attempt.year} paper <ArrowRight />
              </Link>
            </Button>
          </li>
        )}

        <li className={cn("flex flex-col", attempt ? "lg:col-span-7 lg:py-8" : "lg:col-span-12")}>
          <StepTitle n={steps}>Read the day&apos;s news</StepTitle>
          {lead ? (
            <>
              <Link href={`/current-affairs#ca-${lead.id}`} className="group mt-5 block rounded-lg">
                <span className="text-sm text-muted-foreground">
                  {CA_CATEGORY_LABELS[lead.category]},{" "}
                  <time dateTime={lead.eventDate}>{formatCaWeekday(lead.eventDate)}</time>
                </span>
                <span className="mt-1.5 block font-display text-2xl leading-tight font-semibold tracking-[-0.02em] text-balance decoration-primary decoration-2 underline-offset-4 group-hover:underline sm:text-[2rem]">
                  {lead.title}
                </span>
                <span className="mt-3 hidden max-w-prose text-muted-foreground sm:block">
                  {clipText(plainText(lead.summaryMd), 170)}
                </span>
              </Link>
              {more.length > 0 && (
                <ul className="mt-6 grid gap-x-8 gap-y-5 border-t pt-5 sm:grid-cols-2">
                  {more.map((item) => (
                    <li key={item.id}>
                      <Link
                        href={`/current-affairs#ca-${item.id}`}
                        className="group block rounded-lg"
                      >
                        <span className="text-sm text-muted-foreground">
                          {CA_CATEGORY_LABELS[item.category]}
                        </span>
                        <span className="mt-0.5 block font-medium decoration-primary underline-offset-4 group-hover:underline">
                          {item.title}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </>
          ) : (
            <p className="mt-3 text-muted-foreground">
              Kerala and national current affairs, a few lines per story.
            </p>
          )}
          <div className="mt-4 flex flex-wrap gap-x-6">
            <TextLink href="/current-affairs">All current affairs</TextLink>
            {news.latestDigest && (
              <TextLink href={`/current-affairs/week/${news.latestDigest.slug}`}>
                Weekly digest
              </TextLink>
            )}
          </div>
        </li>
      </ol>

      <div className="mt-12 rounded-[2rem] border px-6 py-6 sm:mt-16 sm:px-8 sm:py-7">
        <div className="flex flex-wrap items-center justify-between gap-x-6">
          <h3 className="text-lg font-semibold">Where the 2026 exam stands</h3>
          <TextLink href="/kerala-high-court-assistant">
            Dates, eligibility and exam pattern
          </TextLink>
        </div>
        {dates && (
          <ol className="mt-4 grid gap-y-3 sm:auto-cols-fr sm:grid-flow-col">
            {dates.map((d, i) => (
              <li
                key={d.label}
                className="relative flex items-baseline justify-between gap-4 sm:block sm:pt-6"
              >
                {/* The rail is solid up to the last announced date. */}
                <span aria-hidden="true" className="absolute inset-x-0 top-1.5 hidden sm:block">
                  {i < dates.length - 1 && (
                    <span
                      className={cn(
                        "absolute inset-x-0 border-t-2",
                        dates[i + 1].pending ? "border-dashed border-input" : "border-primary",
                      )}
                    />
                  )}
                  <span
                    className={cn(
                      "absolute -top-[5px] size-3 rounded-full",
                      d.pending ? "border-2 border-input bg-background" : "bg-primary",
                    )}
                  />
                </span>
                <span
                  className={cn(
                    "block",
                    i === nextDate ? "font-semibold" : "text-muted-foreground",
                  )}
                >
                  {i === nextDate ? `Next: ${d.label}` : d.label}
                </span>
                <span
                  className={cn(
                    "block tabular-nums",
                    d.pending ? "text-muted-foreground" : "font-medium",
                  )}
                >
                  {d.value}
                </span>
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}

function StepTitle({
  n,
  inverse,
  children,
}: {
  n: number;
  inverse?: boolean;
  children: React.ReactNode;
}) {
  return (
    <h3 className="flex items-baseline gap-3 font-display text-2xl leading-tight font-semibold tracking-[-0.02em]">
      <span className={inverse ? undefined : "text-primary"}>{n}</span>
      {children}
    </h3>
  );
}

function TextLink({
  href,
  className,
  children,
}: {
  href: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "inline-flex min-h-11 items-center rounded-md font-medium text-primary underline-offset-4 hover:underline",
        className,
      )}
    >
      {children}
    </Link>
  );
}

/** Story text without its Markdown marks, for a short preview. */
const plainText = (md: string) =>
  md.replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/[*_`#>]/g, "");
