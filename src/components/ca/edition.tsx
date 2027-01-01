import Link from "next/link";
import { CalendarDays, CheckCircle2, Clock, Layers, LockKeyhole } from "lucide-react";
import { UnlockTrigger } from "@/components/bundles/unlock-dialog";
import { CaItemEntry } from "@/components/ca/ca-item";
import { CA_CATEGORY_ICONS } from "@/components/ca/category-icon";
import {
  addDays,
  CA_CATEGORY_LABELS,
  CA_EDITION_TIME_LABEL,
  formatCaTime,
  formatCaWeekday,
  type CaCategoryKey,
  type EditionStatus,
} from "@/lib/ca/constants";
import type { CaEdition, CaEditionSummary, CaPublicItem } from "@/lib/ca/queries";
import { cn } from "@/lib/utils";

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** A day's edition on its own page. */
export const editionHref = (date: string) => `/current-affairs/${date}`;

/** "Today's edition", "Yesterday's edition", or the weekday. */
export function editionLabel(date: string, today: string) {
  if (date === today) return "Today's edition";
  if (date === addDays(today, -1)) return "Yesterday's edition";
  return `${new Intl.DateTimeFormat("en-IN", { weekday: "long", timeZone: "UTC" }).format(new Date(`${date}T00:00:00Z`))}'s edition`;
}

/** Above the stories while today's edition is not out: is it coming, late, or is it the weekend? */
export function EditionStatusCard({
  status,
  latest,
  today,
  reviseHref,
  lockedBy,
  className,
}: {
  status: EditionStatus;
  latest: CaEditionSummary | null;
  today: string;
  reviseHref: string;
  /** The bundle that sells Quick revise, for a reader without it. */
  lockedBy?: string;
  className?: string;
}) {
  const nextLabel = `${status.next === addDays(today, 1) ? "Tomorrow" : formatCaWeekday(status.next)}, ${CA_EDITION_TIME_LABEL}`;
  const view = {
    out: {
      icon: CheckCircle2,
      tone: "bg-success-soft text-success-soft-foreground",
      title: "Today's edition is out",
      body: latest
        ? `${plural(latest.count, "story", "stories")}${latest.publishedAt ? `, published at ${formatCaTime(latest.publishedAt)}` : ""}.`
        : "",
    },
    soon: {
      icon: Clock,
      tone: "bg-primary-soft text-primary-soft-foreground",
      title: `Today's edition arrives at ${CA_EDITION_TIME_LABEL}`,
      body: latest ? `Meanwhile, catch up on ${editionLabel(latest.date, today).toLowerCase()} below.` : "",
    },
    late: {
      icon: Clock,
      tone: "bg-primary-soft text-primary-soft-foreground",
      title: "Today's edition is on its way",
      body: `It usually goes up at ${CA_EDITION_TIME_LABEL}. Check back shortly.`,
    },
    off: {
      icon: CalendarDays,
      tone: "bg-muted text-foreground",
      title: "No new edition today",
      body: "News goes up Monday to Friday. A good day to revise the week.",
    },
  }[status.kind];
  const Icon = view.icon;

  return (
    <div className={cn("flex flex-col gap-4 rounded-2xl border bg-card p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5", className)} role="status">
      <div className="flex items-start gap-3">
        <span className={cn("inline-flex size-10 shrink-0 items-center justify-center rounded-xl", view.tone)}>
          <Icon className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="font-medium">{view.title}</p>
          {view.body && <p className="mt-0.5 text-sm text-muted-foreground">{view.body}</p>}
        </div>
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2 text-sm sm:justify-end">
        {status.kind === "off" ? (
          <UnlockTrigger
            bundleId={lockedBy}
            href={reviseHref}
            after={reviseHref}
            className="inline-flex items-center gap-1.5 font-medium text-primary hover:underline"
          >
            {lockedBy ? <LockKeyhole className="size-4" aria-hidden="true" /> : <Layers className="size-4" aria-hidden="true" />} Quick revise
          </UnlockTrigger>
        ) : null}
        {status.kind === "off" && (
          <p className="text-muted-foreground">
            Next edition: <span className="font-medium text-foreground">{nextLabel}</span>
          </p>
        )}
      </div>
    </div>
  );
}

function groupByCategory(items: CaPublicItem[]) {
  const groups: { category: CaCategoryKey; items: CaPublicItem[] }[] = [];
  for (const item of items) {
    const last = groups.at(-1);
    if (last?.category === item.category) last.items.push(item);
    else groups.push({ category: item.category, items: [item] });
  }
  return groups;
}

/**
 * One day's edition. `mode`:
 * - "grouped": one card per category (the normal view);
 * - "flat": one card, no category labels (when filtered to one category);
 * - "search": one card, each item labelled with its category.
 *
 * In the feed, the day's heading links to the day's own page. `standalone`: on that page, where the page
 * already has the date as its h1, the section drops its own heading and the headings inside move up a level.
 */
export function EditionSection({
  edition,
  today,
  mode,
  standalone = false,
}: {
  edition: CaEdition;
  today: string;
  mode: "grouped" | "flat" | "search";
  standalone?: boolean;
}) {
  const id = `edition-${edition.date}`;
  const groups = groupByCategory(edition.items);
  const count = edition.items.length;
  const GroupHeading = standalone ? "h2" : "h3";
  const itemLevel = standalone ? 3 : 4;

  return (
    <section aria-labelledby={standalone ? undefined : id} aria-label={standalone ? "Stories" : undefined} className="scroll-mt-24">
      {!standalone && (
        <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
          <div>
            <p className="text-sm font-medium text-primary">{editionLabel(edition.date, today)}</p>
            <h2 id={id} className="mt-0.5 text-2xl font-medium">
              <Link href={editionHref(edition.date)} className="hover:text-primary hover:underline">
                {formatCaWeekday(edition.date)}
              </Link>
            </h2>
          </div>
          <p className="text-sm text-muted-foreground tabular-nums">
            {plural(count, "story", "stories")}
            {edition.publishedAt && ` · published ${formatCaTime(edition.publishedAt)}`}
          </p>
        </div>
      )}

      <div className={cn("space-y-4", !standalone && "mt-5")}>
        {mode === "grouped" ? (
          groups.map((g) => {
            const Icon = CA_CATEGORY_ICONS[g.category];
            return (
              <section
                key={g.category}
                id={`${id}-${g.category}`}
                aria-labelledby={`${id}-${g.category}-h`}
                className="scroll-mt-24 overflow-hidden rounded-2xl border bg-card"
              >
                <div className="flex items-center gap-2.5 border-b bg-muted/40 px-4 py-2.5 sm:px-5">
                  <span className="inline-flex size-7 items-center justify-center rounded-lg bg-primary-soft text-primary-soft-foreground">
                    <Icon className="size-4" aria-hidden="true" />
                  </span>
                  <GroupHeading id={`${id}-${g.category}-h`} className="font-medium">
                    {CA_CATEGORY_LABELS[g.category]}
                  </GroupHeading>
                  <span className="text-sm text-muted-foreground tabular-nums">{g.items.length}</span>
                </div>
                <div className="divide-y px-4 sm:px-5">
                  {g.items.map((item) => (
                    <CaItemEntry
                      key={item.id}
                      item={item}
                      headingLevel={itemLevel}
                      showDate={false}
                      showCategory={false}
                      editionDate={edition.date}
                    />
                  ))}
                </div>
              </section>
            );
          })
        ) : (
          <div className="overflow-hidden rounded-2xl border bg-card">
            <div className="divide-y px-4 sm:px-5">
              {edition.items.map((item) => (
                <CaItemEntry
                  key={item.id}
                  item={item}
                  headingLevel={standalone ? 2 : 3}
                  showDate={false}
                  showCategory={mode === "search"}
                  editionDate={edition.date}
                />
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
