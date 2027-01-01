import { FileText } from "lucide-react";
import { MarkdownContent } from "@/components/content/markdown";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

type KeyDate = { label: string; value: string; pending: boolean };

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

const PENDING = /^(to be announced|tba|tbd|not announced|awaited|soon)\.?$/i;

/**
 * The key dates field has two parts, split by a line that is just "---": the lines above it are the short
 * timeline on the home and exam pages; the lines below are extra notification details (fee, pay, vacancies…)
 * shown, together with the short list, in the "Full notification details" dialog. No "---" means no details.
 */
export function splitKeyDates(md: string): { summary: string; details: string } {
  const lines = md.replace(/\r\n/g, "\n").split("\n");
  const at = lines.findIndex((l) => /^\s*-{3,}\s*$/.test(l));
  if (at === -1) return { summary: md, details: "" };
  return { summary: lines.slice(0, at).join("\n").trim(), details: lines.slice(at + 1).join("\n").trim() };
}

/**
 * Admins write key dates as a Markdown list: "- **Label:** value". When every line has that shape we draw
 * a timeline; anything else falls back to plain Markdown so free-form notes still render.
 */
export function parseKeyDates(md: string): KeyDate[] | null {
  const lines = md
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return null;
  const items: KeyDate[] = [];
  for (const line of lines) {
    const m = line.match(/^[-*+]\s+\*\*(.+?)\*\*\s*(.*)$/);
    if (!m) return null;
    const label = m[1].replace(/:\s*$/, "").trim();
    const value = m[2].replace(/^[:\-–]\s*/, "").trim();
    if (!label) return null;
    items.push({ label, value: value || "To be announced", pending: !value || PENDING.test(value) });
  }
  return items;
}

export type LastDate = { iso: string; day: string; year: string; extended: boolean };

/**
 * The last date to apply, from the key date whose label says "last date" (value like "4 Jan 2027 (extended)").
 * Null when there is none or it isn't a full date.
 */
export function lastDateToApply(full: string): LastDate | null {
  const item = parseKeyDates(splitKeyDates(full).summary)?.find((i) => /last date/i.test(i.label) && !i.pending);
  const m = item?.value.match(/(\d{1,2})\s+([a-z]{3,9})\.?,?\s+(\d{4})/i);
  if (!item || !m) return null;
  const month = MONTHS.findIndex((name) => name.toLowerCase().startsWith(m[2].slice(0, 3).toLowerCase()));
  if (month === -1) return null;
  const iso = `${m[3]}-${String(month + 1).padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return { iso, day: `${Number(m[1])} ${MONTHS[month]}`, year: m[3], extended: /extend/i.test(item.value) };
}

/** The same, but null once it has passed. `today` is YYYY-MM-DD in India. */
export function openLastDate(full: string, today: string): LastDate | null {
  const last = lastDateToApply(full);
  return last && last.iso >= today ? last : null;
}

export function KeyDatesTimeline({ md: full, compact = false }: { md: string; compact?: boolean }) {
  const md = splitKeyDates(full).summary;
  if (!md.trim()) {
    return <p className="text-muted-foreground">Dates will be posted here once announced.</p>;
  }
  const items = parseKeyDates(md);
  if (!items) return <MarkdownContent>{md}</MarkdownContent>;

  return (
    <ol className="relative">
      {items.map((item, i) => {
        const last = i === items.length - 1;
        return (
          <li key={`${item.label}-${i}`} className={cn("relative flex gap-4", !last && (compact ? "pb-4" : "pb-8"))}>
            {/* Rail: a node per step, joined by a line to the next one. The line hangs off the <li> (not the node
                column, which only stretches to the text height) so it spans the padding gap down to the next node.
                It is solid up to an announced step and dashed towards one still to be announced. */}
            {!last && (
              <span
                aria-hidden="true"
                className={cn(
                  "absolute top-[1.625rem] -bottom-0.5 left-[11px] w-0",
                  items[i + 1].pending ? "border-l-2 border-dashed border-input" : "border-l-2 border-primary/50",
                )}
              />
            )}
            <div className="relative flex w-6 shrink-0 justify-center" aria-hidden="true">
              <span
                className={cn(
                  "relative z-10 mt-0.5 grid size-6 place-items-center rounded-full text-[0.6875rem] font-semibold tabular-nums",
                  item.pending
                    ? "border border-dashed border-input bg-card text-muted-foreground"
                    : "bg-primary text-primary-foreground",
                )}
              >
                {i + 1}
              </span>
            </div>

            <div
              className={cn(
                "flex min-w-0 flex-1 gap-x-4 gap-y-1",
                compact ? "flex-col items-start" : "flex-wrap items-baseline justify-between",
              )}
            >
              <span className="font-medium">{item.label}</span>
              {item.pending ? (
                <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium whitespace-nowrap text-muted-foreground">
                  {item.value}
                </span>
              ) : (
                <span
                  className={cn(
                    // Wraps rather than overflowing the card when an admin writes a long value.
                    "min-w-0 font-display font-medium text-pretty break-words text-primary-soft-foreground tabular-nums",
                    compact ? "text-base" : "text-lg",
                  )}
                >
                  {item.value}
                </span>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/** True when nothing in the key dates has been announced yet: drives the "Awaiting notification" chip. */
export function keyDatesAllPending(full: string) {
  const md = splitKeyDates(full).summary;
  const items = parseKeyDates(md);
  return !md.trim() || (items !== null && items.every((i) => i.pending));
}

/**
 * "Full notification details" button and dialog: the short key dates plus the details below "---".
 * Renders nothing when the admin hasn't written any details.
 */
export function NotificationDetails({ md, className }: { md: string; className?: string }) {
  const { summary, details } = splitKeyDates(md);
  if (!details) return null;
  const all = [summary, details].filter(Boolean).join("\n");
  const items = parseKeyDates(all);

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className={className}>
          <FileText /> Full notification details
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-lg">
        <DialogTitle>Notification details</DialogTitle>
        <DialogDescription>From the official notification. Always confirm on the recruitment portal.</DialogDescription>
        {items ? (
          <dl className="divide-y rounded-xl border text-[0.9375rem]">
            {items.map((item, i) => (
              <div key={`${item.label}-${i}`} className="grid gap-x-4 gap-y-0.5 px-4 py-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
                <dt className="text-muted-foreground">{item.label}</dt>
                <dd className={cn("min-w-0 font-medium break-words", item.pending && "text-muted-foreground")}>
                  <MarkdownContent className="[&_p]:my-0">{item.value}</MarkdownContent>
                </dd>
              </div>
            ))}
          </dl>
        ) : (
          <MarkdownContent>{all}</MarkdownContent>
        )}
      </DialogContent>
    </Dialog>
  );
}
