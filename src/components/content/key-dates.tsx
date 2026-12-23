import { MarkdownContent } from "@/components/content/markdown";
import { cn } from "@/lib/utils";

type KeyDate = { label: string; value: string; pending: boolean };

const PENDING = /^(to be announced|tba|tbd|not announced|awaited|soon)\.?$/i;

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

export function KeyDatesTimeline({ md, compact = false }: { md: string; compact?: boolean }) {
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
export function keyDatesAllPending(md: string) {
  const items = parseKeyDates(md);
  return !md.trim() || (items !== null && items.every((i) => i.pending));
}
