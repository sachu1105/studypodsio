"use client";

import Link from "next/link";
import { Rocket, Search, ShieldHalf, X } from "lucide-react";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { EntryDetails } from "@/components/guides/entry-details";
import { useOpenFromHash } from "@/components/guides/entry-list";
import { Badge } from "@/components/ui/badge";
import { searchEntries } from "@/lib/guides/space/search";
import { AREAS, areaHref, KINDS, type Area, type Entry } from "@/lib/guides/space/types";
import { cn } from "@/lib/utils";

const TRY = ["Chandrayaan", "1975", "surface to air", "first Indian in space", "MIRV"];
const ICONS = { space: Rocket, missiles: ShieldHalf };

/** One search over both tabs, then the tabs. While something is typed, its results take the place of the page. */
export function SpaceFinder({ area, entries, papers, children }: { area: Area; entries: Entry[]; papers: number[]; children: React.ReactNode }) {
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const deferred = useDeferredValue(query);
  const results = useMemo(() => searchEntries(entries, deferred), [entries, deferred]);
  const searching = query.trim() !== "";
  useOpenFromHash();

  // The search is kept in the address, so Back from a paper returns to the same results.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("q");
    if (q) setQuery(q);
  }, []);
  function change(value: string) {
    setQuery(value);
    window.history.replaceState(window.history.state, "", value.trim() ? `?q=${encodeURIComponent(value.trim())}` : window.location.pathname);
  }

  return (
    <>
      <div className="mx-auto mt-7 max-w-3xl sm:mt-9">
        <form role="search" aria-label="Search space missions and missiles" onSubmit={(e) => e.preventDefault()}>
          <div className="group relative flex h-16 items-center rounded-full border bg-card shadow-lg shadow-black/5 transition-[border-color,box-shadow] duration-300 focus-within:border-primary focus-within:shadow-[0_0_0_4px_var(--primary-soft)]">
            <Search className="pointer-events-none absolute left-6 size-5 text-muted-foreground transition-colors group-focus-within:text-primary" aria-hidden="true" />
            <input
              ref={input}
              type="search"
              value={query}
              onChange={(e) => change(e.target.value)}
              aria-label="Mission, missile, year or type"
              placeholder={area === "space" ? "Type Chandrayaan, or 1975" : "Type Agni, or anti-tank"}
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="search"
              className="h-full w-full min-w-0 rounded-full bg-transparent pr-14 pl-14 text-base outline-none placeholder:text-muted-foreground focus-visible:outline-none sm:text-lg [&::-webkit-search-cancel-button]:hidden"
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
        {!searching && (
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
      </div>

      <p role="status" className="sr-only">
        {searching && query === deferred ? (results.length ? `${results.length} found. First: ${results[0].name}` : "Nothing found") : ""}
      </p>
      {searching && (
        <div className="mx-auto mt-6 max-w-3xl">
          {results.length === 0 ? (
            <p className="rounded-2xl border bg-card p-5 text-muted-foreground">
              Nothing found for “{query.trim()}”. Try a name such as Agni, a year such as 2013, or a type such as anti-tank.
            </p>
          ) : (
            <ul className="space-y-3" aria-label="Results">
              {results.map((e) => (
                <li key={e.id}>
                  <article className="rounded-2xl border bg-card p-5 sm:p-6">
                    <p className="text-sm text-muted-foreground">
                      <span className="font-medium text-primary">{KINDS[e.kind]}</span> · {e.date}
                    </p>
                    <h2 className="mt-1 mb-4 flex flex-wrap items-center gap-2.5 text-xl font-semibold sm:text-2xl">
                      {e.name}
                      {e.planned && <Badge variant="review" className="font-sans tracking-normal">Planned</Badge>}
                    </h2>
                    <EntryDetails entry={e} papers={papers} />
                  </article>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Hidden, not removed: cards opened before the search stay open after it. */}
      <div hidden={searching}>
        <nav aria-label="Space or missiles" className="mt-10 flex justify-center sm:mt-12">
          <ul className="flex w-full max-w-sm gap-1 rounded-full border bg-subtle p-1">
            {(Object.keys(AREAS) as Area[]).map((a) => {
              const Icon = ICONS[a];
              return (
                <li key={a} className="flex-1">
                  <Link
                    href={areaHref(a)}
                    scroll={false}
                    aria-current={a === area ? "page" : undefined}
                    className={cn(
                      "flex h-11 items-center justify-center gap-2 rounded-full font-medium transition-colors",
                      a === area ? "bg-card text-foreground shadow-sm ring-1 ring-border" : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <Icon className="size-4" aria-hidden="true" /> {AREAS[a]}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        {children}
      </div>
    </>
  );
}
