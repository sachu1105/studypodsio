"use client";

import * as React from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, RotateCcw } from "lucide-react";
import { BookmarkButton } from "@/components/ca/bookmarks";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CA_CATEGORY_LABELS, formatCaShort } from "@/lib/ca/constants";
import type { CaPublicItem } from "@/lib/ca/queries";

/** One story per screen. Next/previous with the buttons, arrow keys, or a swipe. */
export function ReviseDeck({ items, summaries }: { items: CaPublicItem[]; summaries: React.ReactNode[] }) {
  const [index, setIndex] = React.useState(0);
  const touch = React.useRef<{ x: number; y: number } | null>(null);
  const headingRef = React.useRef<HTMLHeadingElement>(null);
  const moved = React.useRef(false);
  const total = items.length;
  const done = index >= total;

  const go = React.useCallback((to: number) => {
    moved.current = true;
    setIndex(Math.max(0, Math.min(total, to)));
  }, [total]);

  // Move focus to the new story so screen readers and keyboard users follow along.
  React.useEffect(() => {
    if (moved.current) headingRef.current?.focus();
  }, [index]);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName))) return;
      if (e.key === "ArrowRight") go(index + 1);
      else if (e.key === "ArrowLeft") go(index - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, index]);

  const onTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    touch.current = { x: t.clientX, y: t.clientY };
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    const start = touch.current;
    touch.current = null;
    if (!start) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    // A clear horizontal swipe, not a scroll.
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) go(index + (dx < 0 ? 1 : -1));
  };

  const item = items[index];
  const progress = Math.round((Math.min(index + 1, total) / total) * 100);

  return (
    <div className="mx-auto max-w-2xl">
      <div className="flex items-center justify-between gap-3 text-sm text-muted-foreground">
        <span aria-live="polite">{done ? `All ${total} done` : `Story ${index + 1} of ${total}`}</span>
        <span className="hidden sm:inline">Swipe or use ← → keys</span>
      </div>
      <div
        className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted"
        role="progressbar"
        aria-label="Revision progress"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={done ? 100 : progress}
      >
        <div className="h-full rounded-full bg-ink transition-[width] duration-300 motion-reduce:transition-none" style={{ width: `${done ? 100 : progress}%` }} />
      </div>

      <div onTouchStart={onTouchStart} onTouchEnd={onTouchEnd} className="mt-5 touch-pan-y">
        {done ? (
          <section className="flex min-h-[22rem] flex-col items-start justify-center rounded-2xl border bg-card p-6 sm:p-8">
            <h2 ref={headingRef} tabIndex={-1} className="text-2xl font-medium outline-none">
              That&apos;s the week revised
            </h2>
            <p className="mt-2 text-muted-foreground">
              You went through {total} {total === 1 ? "story" : "stories"}. Go through them again, or read the
              weekly digest.
            </p>
            <div className="mt-6 flex flex-wrap gap-2">
              <Button onClick={() => go(0)} variant="outline">
                <RotateCcw /> Start again
              </Button>
              <Button asChild>
                <Link href="/current-affairs">Back to current affairs</Link>
              </Button>
            </div>
          </section>
        ) : (
          <article
            key={item.id}
            aria-labelledby="revise-title"
            className="flex min-h-[22rem] flex-col rounded-2xl border bg-card p-5 motion-safe:animate-in motion-safe:fade-in-0 sm:p-8"
          >
            <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              <Badge variant="primary">{CA_CATEGORY_LABELS[item.category]}</Badge>
              <time dateTime={item.eventDate}>{formatCaShort(item.eventDate)}</time>
            </p>
            <h2 id="revise-title" ref={headingRef} tabIndex={-1} className="mt-3 text-2xl leading-snug font-medium text-pretty outline-none">
              {item.title}
            </h2>
            <div className="mt-3 flex-1 text-[1.0625rem]">{summaries[index]}</div>
            <div className="mt-5 flex items-center justify-between gap-3 border-t pt-4">
              {item.sourceUrl ? (
                <a
                  href={item.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  className="text-sm text-muted-foreground underline decoration-border underline-offset-4 hover:text-foreground"
                >
                  Source: {item.sourceName}
                  <span className="sr-only"> (opens in a new tab)</span>
                </a>
              ) : (
                <span className="text-sm text-muted-foreground">Source: {item.sourceName}</span>
              )}
              <BookmarkButton id={item.id} title={item.title} />
            </div>
          </article>
        )}
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3">
        <Button variant="outline" size="lg" onClick={() => go(index - 1)} disabled={index === 0}>
          <ChevronLeft /> Previous
        </Button>
        <Button size="lg" onClick={() => go(index + 1)} disabled={done}>
          {index === total - 1 ? "Finish" : "Next"} <ChevronRight />
        </Button>
      </div>
    </div>
  );
}
