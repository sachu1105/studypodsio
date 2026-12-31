"use client";

import Link from "next/link";
import { ArrowRight, ArrowRightLeft, History, Lightbulb, Search, X } from "lucide-react";
import { useDeferredValue, useEffect, useId, useMemo, useRef, useState } from "react";
import { NumberTile } from "@/components/constitution/number-tile";
import { useConstitutionIndex } from "@/components/constitution/use-index";
import { articleHref } from "@/lib/constitution/href";
import { searchConstitution } from "@/lib/constitution/search";
import type { IndexEntry } from "@/lib/constitution/types";
import { cn } from "@/lib/utils";

const TRY = ["21A", "right to education", "pardon", "president's rule", "42nd amendment", "7th schedule"];

const tile = (e: IndexEntry) => (e.kind === "preamble" ? "WE" : e.kind === "schedule" ? `S${e.id}` : e.id);
const kindLabel = (e: IndexEntry) =>
  e.kind === "article" ? `Article ${e.id}` : e.kind === "schedule" ? `Schedule ${e.id}` : e.kind === "amendment" ? "Amendment" : "Opening words";

/**
 * Search by number, name or everyday words. Results appear while typing: the best match opened out with its
 * latest change and memory trick, the rest below it. `children` shows while the box is empty.
 */
export function ConstitutionFinder({ children, compact = false, placeholder }: { children?: React.ReactNode; compact?: boolean; placeholder?: string }) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const { index, failed, start } = useConstitutionIndex();

  // The hub keeps the search in the address, so Back from an Article returns to the same results.
  useEffect(() => {
    if (compact) return;
    const q = new URLSearchParams(window.location.search).get("q");
    if (q) {
      setQuery(q);
      start();
    }
  }, [compact, start]);

  function change(value: string) {
    setQuery(value);
    if (!index) start();
    if (compact) return;
    const url = value.trim() ? `?q=${encodeURIComponent(value.trim())}` : window.location.pathname;
    window.history.replaceState(window.history.state, "", url);
  }

  // "/" jumps to the box from anywhere on the page.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (e.key !== "/" || e.ctrlKey || e.metaKey || /^(input|textarea|select)$/i.test(el.tagName) || el.isContentEditable) return;
      e.preventDefault();
      input.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const deferred = useDeferredValue(query);
  const results = useMemo(() => (index && deferred.trim() ? searchConstitution(index, deferred) : []), [index, deferred]);
  const searching = query.trim() !== "";
  const [top, ...rest] = results;

  return (
    <div>
      <form
        role="search"
        aria-label="Search the Constitution"
        onSubmit={(e) => {
          e.preventDefault();
          document.getElementById(`${id}-top`)?.click();
        }}
      >
        <div
          className={cn(
            "group relative flex items-center rounded-full border bg-card transition-[border-color,box-shadow] duration-300 focus-within:border-primary focus-within:shadow-[0_0_0_4px_var(--primary-soft)]",
            compact ? "h-12" : "h-16 shadow-lg shadow-black/5",
          )}
        >
          <Search className={cn("pointer-events-none absolute text-muted-foreground transition-colors group-focus-within:text-primary", compact ? "left-4 size-4.5" : "left-6 size-5")} aria-hidden="true" />
          <input
            ref={input}
            type="search"
            value={query}
            onChange={(e) => change(e.target.value)}
            onFocus={start}
            aria-label="Article number or topic"
            aria-controls={`${id}-results`}
            placeholder={placeholder ?? (compact ? "Find another Article" : "Type 21A, or “pardon”")}
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="search"
            className={cn(
              "h-full w-full min-w-0 rounded-full bg-transparent text-base outline-none placeholder:text-muted-foreground focus-visible:outline-none [&::-webkit-search-cancel-button]:hidden",
              compact ? "pr-12 pl-11" : "pr-14 pl-14 sm:text-lg",
            )}
          />
          {searching && (
            <button
              type="button"
              onClick={() => {
                change("");
                input.current?.focus();
              }}
              className="absolute right-2 grid size-10 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <X className="size-4" aria-hidden="true" />
              <span className="sr-only">Clear search</span>
            </button>
          )}
        </div>
      </form>

      {!compact && !searching && (
        <ul aria-label="Try a search" className="mt-4 flex flex-wrap justify-center gap-2">
          {TRY.map((t) => (
            <li key={t}>
              <button type="button" onClick={() => change(t)} className="rounded-full border bg-card px-3.5 py-1.5 text-sm text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground">
                {t}
              </button>
            </li>
          ))}
        </ul>
      )}

      <div id={`${id}-results`}>
        <p role="status" className="sr-only">
          {searching && index && query === deferred ? (results.length ? `${results.length} results. Best match: ${kindLabel(top)}, ${top.title}` : "No results") : ""}
        </p>
        {searching && (
          <div className="mt-5 text-left">
            {failed ? (
              <p className="rounded-2xl border bg-card p-5 text-muted-foreground">
                The search couldn&apos;t load. Check your connection and{" "}
                <button type="button" onClick={start} className="font-medium text-primary underline-offset-4 hover:underline">
                  try again
                </button>
                .
              </p>
            ) : !index ? (
              <div className="h-44 animate-pulse rounded-3xl bg-muted" aria-hidden="true" />
            ) : !top ? (
              <p className="rounded-2xl border bg-card p-5 text-muted-foreground">
                Nothing found for “{query.trim()}”. Try a number such as 32, or a simpler word such as “writs”.
              </p>
            ) : (
              <>
                <TopResult key={top.href} entry={top} id={`${id}-top`} />
                {rest.length > 0 && (
                  <ul className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-2" aria-label="More results">
                    {rest.map((e, i) => (
                      <li
                        key={e.href}
                        className="animate-in fill-mode-backwards duration-300 fade-in-0 slide-in-from-bottom-2"
                        style={{ animationDelay: `${80 + i * 45}ms` }}
                      >
                        <Link href={e.href} className="group flex items-center gap-4 rounded-2xl border bg-card p-3 pr-4 transition-colors hover:border-primary/40 hover:bg-subtle">
                          <NumberTile size="sm" muted={e.omitted}>{tile(e)}</NumberTile>
                          <span className="min-w-0 flex-1">
                            <span className="line-clamp-1 font-medium">{e.title}</span>
                            <span className="line-clamp-1 text-sm text-muted-foreground">{e.omitted ? "No longer in force. " : ""}{e.gist}</span>
                          </span>
                          <ArrowRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </div>
        )}
      </div>
      {!searching && children}
    </div>
  );
}

function TopResult({ entry: e, id }: { entry: IndexEntry; id: string }) {
  // Each line follows the one above it, like an answer being written out.
  const line = (i: number) => ({ className: "animate-in fill-mode-backwards duration-500 fade-in-0 slide-in-from-bottom-1", style: { animationDelay: `${i * 110}ms` } });
  return (
    <article className="rounded-3xl border bg-card p-5 shadow-lg shadow-black/5 sm:p-7">
      <div className="flex items-start gap-4 sm:gap-6">
        <NumberTile size="lg" muted={e.omitted} className="animate-in duration-300 zoom-in-90 fade-in-0">
          {tile(e)}
        </NumberTile>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-primary">
            {kindLabel(e)}
            {e.part && <span className="text-muted-foreground"> · Part {e.part}</span>}
            {e.omitted && <span className="text-muted-foreground"> · No longer in force</span>}
          </p>
          <h2 className="mt-1 text-xl font-semibold text-balance sm:text-2xl">
            <Link id={id} href={e.href} className="hover:text-primary">
              {e.title}
            </Link>
          </h2>
        </div>
      </div>
      <p className={cn("mt-4 text-[1.0625rem] leading-relaxed", line(1).className)} style={line(1).style}>
        {e.gist}
      </p>
      {(e.last || e.tip) && (
        <dl className="mt-4 space-y-2.5 text-[0.9375rem]">
          {e.last && (
            <div className={cn("flex gap-3", line(2).className)} style={line(2).style}>
              <dt className="shrink-0">
                <History className="mt-1 size-4 text-primary" aria-hidden="true" />
                <span className="sr-only">Latest change</span>
              </dt>
              <dd className="min-w-0 text-muted-foreground">
                {e.last}
                {(e.changes ?? 0) > 1 && ` (${e.changes} changes in all)`}
              </dd>
            </div>
          )}
          {e.tip && (
            <div className={cn("flex gap-3", line(3).className)} style={line(3).style}>
              <dt className="shrink-0">
                <Lightbulb className="mt-1 size-4 text-primary" aria-hidden="true" />
                <span className="sr-only">How to remember it</span>
              </dt>
              <dd className="min-w-0 text-muted-foreground">{e.tip}</dd>
            </div>
          )}
        </dl>
      )}
      <div className={cn("mt-5 flex flex-wrap items-center gap-x-5 gap-y-3 border-t pt-4 text-sm font-medium", line(4).className)} style={line(4).style}>
        <Link href={e.href} className="inline-flex items-center gap-1.5 text-primary underline-offset-4 hover:underline">
          {e.kind === "article" && !e.omitted ? "Read the full text" : "See the details"} <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
        {e.twin && (
          <Link href={articleHref(e.twin)} className="inline-flex items-center gap-1.5 text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
            <ArrowRightLeft className="size-4" aria-hidden="true" /> Twin: Article {e.twin}
          </Link>
        )}
      </div>
    </article>
  );
}
