import Link from "next/link";
import { ExternalLink, FileCheck, Lightbulb } from "lucide-react";
import type { Entry } from "@/lib/guides/space/types";

/** What is inside one card. `papers`: years whose objective paper is on the site, so "Asked in" can link to it. */
export function EntryDetails({ entry: e, papers }: { entry: Entry; papers: number[] }) {
  const isMissile = e.area === "missiles" && e.kind !== "milestone";
  const rows: [string, string][] = [
    ["Purpose", e.purpose],
    [e.area === "space" ? "Rocket" : e.kind === "milestone" ? "How" : "Fired from", e.vehicle],
    ...(isMissile ? ([["Range", e.range || "No official figure"]] as [string, string][]) : []),
    [isMissile ? "Status" : e.planned ? "Where it stands" : "Result", e.result],
  ];
  return (
    <div>
      <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-[8rem_1fr]">
        {rows.map(([label, text]) => (
          <div key={label} className="sm:contents">
            <dt className="text-sm text-muted-foreground sm:pt-0.5">{label}</dt>
            <dd className="min-w-0 text-pretty">{text}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-5 flex gap-2.5 rounded-xl bg-primary-soft px-4 py-3 text-primary-soft-foreground">
        <Lightbulb className="mt-1 size-4 shrink-0" aria-hidden="true" />
        <span className="min-w-0 font-medium">
          <span className="sr-only">To remember: </span>
          {e.remember}
        </span>
      </p>
      <p className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-muted-foreground">
        {[...e.asked].sort().map((year) =>
          papers.includes(year) ? (
            <Link key={year} href={`/pyq/${year}-objective`} className="inline-flex items-center gap-1.5 font-medium text-primary underline-offset-4 hover:underline">
              <FileCheck className="size-4" aria-hidden="true" /> Asked in {year}
            </Link>
          ) : (
            <span key={year} className="inline-flex items-center gap-1.5 font-medium text-foreground">
              <FileCheck className="size-4" aria-hidden="true" /> Asked in {year}
            </span>
          ),
        )}
        <a href={e.sourceUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 underline-offset-4 hover:text-foreground hover:underline">
          <ExternalLink className="size-3.5" aria-hidden="true" /> Source: {e.sourceName}
        </a>
      </p>
    </div>
  );
}
