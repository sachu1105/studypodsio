"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { HEAT_STEPS, heatClass } from "@/lib/heat";
import type { PyqAnalysis } from "@/lib/pyq";
import { cn, fmtNum } from "@/lib/utils";

/**
 * Topics × years. Colour = share of that year's paper (one-hue ramp, fixed buckets, so a filter never
 * repaints a cell); the number in each cell is the value itself, so the table is its own data view.
 */
export function PyqHeatmap({ analysis }: { analysis: PyqAnalysis }) {
  const [mode, setMode] = useState<"pct" | "count">("pct");
  const [subject, setSubject] = useState("");
  const subjectName = useMemo(() => new Map(analysis.subjects.map((s) => [s.id, s.name])), [analysis.subjects]);
  const topics = subject ? analysis.topics.filter((t) => t.subjectId === subject) : analysis.topics;
  const years = analysis.years;

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label="Show" className="inline-flex rounded-full border p-0.5">
          {(
            [
              ["pct", "% of paper"],
              ["count", "Questions"],
            ] as const
          ).map(([m, label]) => (
            <Button
              key={m}
              type="button"
              size="sm"
              variant={mode === m ? "soft" : "ghost"}
              aria-pressed={mode === m}
              className="h-8"
              onClick={() => setMode(m)}
            >
              {label}
            </Button>
          ))}
        </div>
        <Select
          aria-label="Subject"
          size="sm"
          className="w-auto min-w-48"
          value={subject}
          emptyLabel="All subjects"
          onValueChange={setSubject}
          options={analysis.subjects.map((s) => ({ value: s.id, label: s.name }))}
        />
      </div>

      <div className="mt-3 overflow-x-auto rounded-xl border bg-card">
        <table className="w-full border-separate border-spacing-0 text-sm">
          <caption className="sr-only">
            {mode === "pct" ? "Share of each year's paper" : "Number of questions"} by topic, sorted by the average share.
          </caption>
          <thead>
            <tr className="text-xs text-muted-foreground">
              <th scope="col" className="sticky left-0 z-10 min-w-40 border-b bg-card px-3 py-2 text-left font-medium sm:min-w-56">
                Topic
              </th>
              {years.map((y) => (
                <th key={y.year} scope="col" className="w-20 border-b px-1.5 py-2 text-center font-medium tabular-nums">
                  {y.year}
                  <span className="block font-normal">{y.total} Q</span>
                </th>
              ))}
              <th scope="col" className="w-24 border-b border-l px-2 py-2 text-center font-semibold text-foreground">
                Average
              </th>
            </tr>
          </thead>
          <tbody>
            {topics.map((t) => (
              <tr key={t.id}>
                <th scope="row" className="sticky left-0 z-10 border-b bg-card px-3 py-1.5 text-left font-normal">
                  {t.href ? (
                    <Link href={t.href} className="font-medium hover:text-primary hover:underline">
                      {t.title}
                    </Link>
                  ) : (
                    <span className="font-medium">{t.title}</span>
                  )}
                  {!subject && <span className="block text-xs text-muted-foreground">{subjectName.get(t.subjectId)}</span>}
                </th>
                {years.map((y) => {
                  const pct = t.pct[y.year] ?? 0;
                  const n = t.counts[y.year] ?? 0;
                  return (
                    <td
                      key={y.year}
                      title={`${t.title}, ${y.year}: ${n} of ${y.total} questions (${fmtNum(pct)}%)`}
                      className="border-b border-l border-card p-0.5 text-center"
                    >
                      <span
                        className={cn(
                          "flex h-9 min-w-12 items-center justify-center rounded-md tabular-nums transition-shadow hover:ring-2 hover:ring-foreground/30",
                          heatClass(pct),
                          pct === 0 && "text-muted-foreground",
                        )}
                      >
                        {pct === 0 ? "–" : mode === "pct" ? `${fmtNum(pct)}%` : n}
                      </span>
                    </td>
                  );
                })}
                <td className="border-b border-l p-0.5 text-center">
                  <span
                    className={cn("flex h-9 min-w-14 items-center justify-center rounded-md font-semibold tabular-nums", heatClass(t.avgPct))}
                    title={`${t.title}: ${t.total} questions in ${t.yearsAsked} of ${years.length} papers`}
                  >
                    {mode === "pct" ? `${fmtNum(t.avgPct)}%` : fmtNum(Math.round((t.total / years.length) * 10) / 10)}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <HeatLegend />
      {mode === "count" && <p className="mt-1 text-xs text-muted-foreground">Average = questions per paper. Colour always shows the share of the paper.</p>}
    </div>
  );
}

export function HeatLegend() {
  return (
    <ul className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-muted-foreground" aria-label="Colour key: share of the paper">
      {HEAT_STEPS.map((s, i) => (
        <li key={s.label} className="flex items-center gap-1.5">
          <span aria-hidden="true" className={cn("inline-block size-4 rounded border", i > 0 && `heat-${i}`)} />
          {s.label}
        </li>
      ))}
    </ul>
  );
}
