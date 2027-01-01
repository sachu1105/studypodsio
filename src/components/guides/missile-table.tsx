"use client";

import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { EntryDetails } from "@/components/guides/entry-details";
import { Badge } from "@/components/ui/badge";
import { KINDS, kinds, type Entry, type Kind } from "@/lib/guides/space/types";
import { cn } from "@/lib/utils";

const RANGES = [
  { id: "any", label: "Any range", test: () => true },
  { id: "short", label: "Under 100 km", test: (km: number) => km < 100 },
  { id: "medium", label: "100 to 1,000 km", test: (km: number) => km >= 100 && km <= 1000 },
  { id: "long", label: "Over 1,000 km", test: (km: number) => km > 1000 },
] as const;
type RangeId = (typeof RANGES)[number]["id"];

/** 1 km to 10,000 km. Each step is ten times the one before, or a 4 km missile would be invisible next to a 5,000 km one. */
const place = (km: number) => (Math.min(Math.max(Math.log10(km), 0), 4) / 4) * 100;
/** Where the nose goes. Never so far left that the missile (1.75rem long) would leave its bar. */
const tip = (km: number) => `max(${place(km)}%, 1.75rem)`;
const TICKS = [1, 10, 100, 1000, 10_000];
const fmt = new Intl.NumberFormat("en-IN");

/** Every missile, shortest range first, with its range drawn to one scale. Tap a row for the whole card. */
export function MissileTable({ missiles, papers }: { missiles: Entry[]; papers: number[] }) {
  const [kind, setKind] = useState<Kind | "all">("all");
  const [range, setRange] = useState<RangeId>("any");
  const present = kinds.filter((k) => missiles.some((m) => m.kind === k));
  const inRange = RANGES.find((r) => r.id === range)!;
  const shown = missiles
    .filter((m) => (kind === "all" || m.kind === kind) && (range === "any" || (m.km !== null && inRange.test(m.km))))
    .sort((a, b) => (a.km ?? Infinity) - (b.km ?? Infinity));

  return (
    <div>
      <div className="space-y-3">
        <Filter label="Type" options={[{ id: "all", label: "All types" }, ...present.map((k) => ({ id: k, label: KINDS[k] }))]} value={kind} onChange={(v) => setKind(v as Kind | "all")} />
        <Filter label="Range" options={RANGES} value={range} onChange={(v) => setRange(v as RangeId)} />
      </div>
      <p role="status" className="mt-5 mb-2 text-sm text-muted-foreground">
        {shown.length === 1 ? "1 missile" : `${shown.length} missiles`}, shortest range first
      </p>
      {shown.length === 0 ? (
        <p className="rounded-2xl border border-dashed p-6 text-muted-foreground">No missile here has both. Try another range.</p>
      ) : (
        <div className="rounded-2xl border bg-card">
          {/* The scale the bars are drawn on. */}
          <div aria-hidden="true" className="hidden items-end border-b px-5 py-2 text-xs text-muted-foreground tabular-nums md:grid md:grid-cols-[13rem_minmax(0,1fr)_1rem] md:gap-6">
            <span>Each mark is ten times farther</span>
            <span className="relative h-4">
              {TICKS.map((t, i) => (
                <span key={t} className={cn("absolute bottom-0 whitespace-nowrap", i === TICKS.length - 1 ? "right-0" : i > 0 && "-translate-x-1/2")} style={i === TICKS.length - 1 ? undefined : { left: `${place(t)}%` }}>
                  {fmt.format(t)} km
                </span>
              ))}
            </span>
          </div>
          <ul className="divide-y">
            {shown.map((m) => (
              <li key={m.id}>
                <details id={m.id} className="group">
                  <summary className="grid min-h-16 cursor-pointer list-none grid-cols-[minmax(0,1fr)_1rem] items-center gap-x-4 gap-y-2.5 px-4 py-3.5 sm:px-5 md:grid-cols-[13rem_minmax(0,1fr)_1rem] md:gap-x-6 [&::-webkit-details-marker]:hidden">
                    <span className="min-w-0">
                      <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-semibold">
                        {m.name}
                        {m.asked.length > 0 && <Badge variant="primary">Asked before</Badge>}
                      </span>
                      <span className="block text-sm text-muted-foreground">{KINDS[m.kind]}</span>
                    </span>
                    <ChevronDown className="size-4 text-muted-foreground transition-transform group-open:rotate-180 md:order-last" aria-hidden="true" />
                    <span className="col-span-2 min-w-0 md:col-span-1">
                      <span className="mb-1.5 block text-sm font-medium tabular-nums">{m.range || "No official figure"}</span>
                      {m.km !== null && (
                        <span aria-hidden="true" className="relative block h-2 rounded-full bg-muted">
                          <span className="block h-full rounded-full bg-primary" style={{ width: `calc(${tip(m.km)} - 1rem)` }} />
                          {/* The missile is the end of the bar, with its nose on the figure. */}
                          <svg viewBox="0 0 28 16" className="absolute top-1/2 h-4 w-7 -translate-x-full -translate-y-1/2" style={{ left: tip(m.km) }}>
                            <path d="M3 1h5l5 4h4c4 0 7 1.5 10 3-3 1.5-6 3-10 3h-4l-5 4H3l2-4V5Z" strokeWidth={1.5} strokeLinejoin="round" className="fill-primary stroke-card" />
                          </svg>
                        </span>
                      )}
                    </span>
                  </summary>
                  <div className="px-4 pt-1 pb-5 sm:px-5">
                    <EntryDetails entry={m} papers={papers} />
                  </div>
                </details>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function Filter({ label, options, value, onChange }: { label: string; options: readonly { id: string; label: string }[]; value: string; onChange: (id: string) => void }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap items-center gap-2">
      <span aria-hidden="true" className="w-full text-sm font-medium sm:w-14">{label}</span>
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          aria-pressed={value === o.id}
          onClick={() => onChange(o.id)}
          className={cn(
            "min-h-9 rounded-full border px-3.5 text-sm transition-colors",
            value === o.id ? "border-foreground bg-foreground font-medium text-background" : "bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
