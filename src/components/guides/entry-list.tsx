"use client";

import { ChevronDown } from "lucide-react";
import { EntryIcon } from "@/components/guides/entry-icon";
import { useEffect } from "react";
import { EntryDetails } from "@/components/guides/entry-details";
import { Badge } from "@/components/ui/badge";
import type { Entry } from "@/lib/guides/space/types";

/** Opens the card an address points at (#chandrayaan-3), from another page or from a link on this one. */
export function useOpenFromHash() {
  useEffect(() => {
    const open = () => {
      const el = document.getElementById(decodeURIComponent(window.location.hash.slice(1)));
      if (!(el instanceof HTMLDetailsElement)) return;
      el.open = true;
      el.scrollIntoView({ block: "center" });
    };
    open();
    window.addEventListener("hashchange", open);
    return () => window.removeEventListener("hashchange", open);
  }, []);
}

const ERAS = [
  { until: 1989, title: "First steps" },
  { until: 2007, title: "Our own rockets" },
  { until: 2019, title: "To the Moon and Mars" },
  { until: Infinity, title: "Landings, people and private rockets" },
];

/** A year on a line for each entry. Tap one to open its card. `eras` puts the space story in chapters. */
export function Timeline({ entries, papers, eras = false }: { entries: Entry[]; papers: number[]; eras?: boolean }) {
  const groups = eras
    ? ERAS.map((era, i) => ({ title: era.title, entries: entries.filter((e) => (e.year ?? 0) <= era.until && (e.year ?? 0) > (ERAS[i - 1]?.until ?? 0)) })).filter((g) => g.entries.length)
    : [{ title: "", entries }];
  return (
    <div className="space-y-8">
      {groups.map((g) => (
        <div key={g.title}>
          {g.title && (
            <h3 className="mb-3 font-semibold">
              {g.title} <span className="font-normal text-muted-foreground">{span(g.entries)}</span>
            </h3>
          )}
          <ol className="divide-y rounded-2xl border bg-card">
            {g.entries.map((e) => (
              <li key={e.id}>
                <details id={e.id} className="group">
                  <summary className="flex min-h-16 cursor-pointer list-none items-center gap-4 px-4 py-3 sm:gap-6 sm:px-5 [&::-webkit-details-marker]:hidden">
                    <span className="w-12 shrink-0 font-display text-lg font-semibold text-primary tabular-nums sm:w-16 sm:text-2xl">{e.year}</span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-semibold">
                        {e.name}
                        {e.planned && <Badge variant="review">Planned</Badge>}
                        {e.asked.length > 0 && <Badge variant="primary">Asked before</Badge>}
                      </span>
                      <span className="mt-0.5 line-clamp-1 text-sm text-muted-foreground group-open:line-clamp-none">{e.date}</span>
                    </span>
                    <EntryIcon entry={e} className="size-5 shrink-0 text-primary/70 transition-[scale,color] duration-300 group-open:scale-110 group-open:text-primary sm:size-6" />
                    <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden="true" />
                  </summary>
                  <div className="px-4 pt-1 pb-5 sm:pr-10 sm:pl-[6.75rem]">
                    <EntryDetails entry={e} papers={papers} />
                  </div>
                </details>
              </li>
            ))}
          </ol>
        </div>
      ))}
    </div>
  );
}

function span(entries: Entry[]) {
  const from = entries[0].year;
  const to = entries.at(-1)!.year;
  return from === to ? String(from) : `${from} to ${to}`;
}
