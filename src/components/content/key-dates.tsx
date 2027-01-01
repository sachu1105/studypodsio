import { FileText } from "lucide-react";
import { MarkdownContent } from "@/components/content/markdown";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { parseKeyDates, splitKeyDates } from "@/lib/key-dates";
import { cn } from "@/lib/utils";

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
