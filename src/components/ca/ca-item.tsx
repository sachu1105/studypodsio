import { ExternalLink } from "lucide-react";
import { BookmarkButton } from "@/components/ca/bookmarks";
import { UnlockLink } from "@/components/ca/unlock";
import { MarkdownContent } from "@/components/content/markdown";
import { Badge } from "@/components/ui/badge";
import { CA_CATEGORY_LABELS, formatCaShort } from "@/lib/ca/constants";
import type { CaPublicItem } from "@/lib/ca/queries";
import { cn } from "@/lib/utils";

/** "Source: PIB" with a link to the original. Every item shows it. */
export function SourceLink({ name, url, className }: { name: string; url: string | null; className?: string }) {
  if (!url) return <span className={cn("text-sm text-muted-foreground", className)}>Source: {name}</span>;
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer nofollow"
      className={cn(
        "inline-flex min-w-0 items-center gap-1 text-sm text-muted-foreground underline decoration-border underline-offset-4 hover:text-foreground hover:decoration-foreground",
        className,
      )}
    >
      <span className="truncate">Source: {name}</span>
      <ExternalLink className="size-3.5 shrink-0" aria-hidden="true" />
      <span className="sr-only">(opens in a new tab)</span>
    </a>
  );
}

export function CaItemEntry({
  item,
  headingLevel = 3,
  showDate = true,
  showCategory = true,
  editionDate,
  className,
}: {
  item: CaPublicItem;
  headingLevel?: 2 | 3 | 4;
  showDate?: boolean;
  showCategory?: boolean;
  /** In an edition: when the event happened on another day, say so next to the source. */
  editionDate?: string;
  className?: string;
}) {
  const Heading = headingLevel === 2 ? "h2" : headingLevel === 4 ? "h4" : "h3";
  const otherDay = editionDate && item.eventDate !== editionDate ? item.eventDate : null;
  return (
    <article id={`ca-${item.id}`} aria-labelledby={`ca-${item.id}-t`} className={cn("scroll-mt-24 py-6", className)}>
      {(showCategory || showDate) && (
        <p className="mb-2 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          {showCategory && <Badge variant="primary">{CA_CATEGORY_LABELS[item.category]}</Badge>}
          {showDate && <time dateTime={item.eventDate}>{formatCaShort(item.eventDate)}</time>}
        </p>
      )}
      <Heading id={`ca-${item.id}-t`} className="font-display text-lg leading-snug font-medium tracking-[-0.01em] text-pretty sm:text-[1.3125rem]">
        {item.title}
      </Heading>
      <CaItemBody item={item} otherDay={otherDay} className="mt-2" />
    </article>
  );
}

/** The story's text, source and Save button, without its headline. */
export function CaItemBody({
  item,
  otherDay = null,
  showDate = false,
  className,
}: {
  item: CaPublicItem;
  otherDay?: string | null;
  showDate?: boolean;
  className?: string;
}) {
  if (item.unlock) return <UnlockLink bundleId={item.unlock} title={item.title} className={className} />;
  return (
    <>
      <MarkdownContent className={cn("text-[0.9375rem] leading-7 text-muted-foreground [&_strong]:font-medium", className)}>
        {item.summaryMd}
      </MarkdownContent>
      <div className="mt-4 flex items-center justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
          <SourceLink name={item.sourceName} url={item.sourceUrl} />
          {(otherDay || showDate) && (
            <span className="text-sm text-muted-foreground">
              {otherDay ? "Event on " : ""}
              <time dateTime={otherDay ?? item.eventDate}>{formatCaShort(otherDay ?? item.eventDate)}</time>
            </span>
          )}
        </div>
        <BookmarkButton id={item.id} title={item.title} />
      </div>
    </>
  );
}
