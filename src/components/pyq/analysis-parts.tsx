import Link from "next/link";
import type { PyqAnalysis } from "@/lib/pyq";
import { fmtNum } from "@/lib/utils";

const pct = (n: number, d: number) => (d ? Math.round((n / d) * 1000) / 10 : 0);

/** Each section's average share of the paper next to its official marks. */
export function SubjectShareTable({ analysis }: { analysis: PyqAnalysis }) {
  const single = analysis.years.length === 1;
  return (
    <div className="overflow-x-auto rounded-xl border bg-card">
      <table className="w-full text-sm">
        <caption className="sr-only">Questions per section</caption>
        <thead className="text-left text-xs text-muted-foreground">
          <tr>
            <th scope="col" className="border-b px-3 py-2 font-medium">Section</th>
            {single ? (
              <th scope="col" className="border-b px-3 py-2 text-right font-medium">Questions</th>
            ) : (
              <th scope="col" className="border-b px-3 py-2 text-right font-medium">Avg. questions</th>
            )}
            <th scope="col" className="border-b px-3 py-2 text-right font-medium">% of paper</th>
            <th scope="col" className="border-b px-3 py-2 text-right font-medium">Syllabus marks</th>
          </tr>
        </thead>
        <tbody>
          {analysis.subjects.map((s) => {
            const total = Object.values(s.counts).reduce((a, b) => a + b, 0);
            return (
              <tr key={s.id}>
                <th scope="row" className="border-b px-3 py-2 text-left font-medium">{s.name}</th>
                <td className="border-b px-3 py-2 text-right tabular-nums">{fmtNum(Math.round((total / analysis.years.length) * 10) / 10)}</td>
                <td className="border-b px-3 py-2 text-right tabular-nums">{fmtNum(s.avgPct)}%</td>
                <td className="border-b px-3 py-2 text-right text-muted-foreground tabular-nums">{s.marks ?? "–"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** Static GK vs current affairs, one bar per paper (accent = static GK, neutral = current affairs). */
export function StaticVsCurrent({ analysis }: { analysis: PyqAnalysis }) {
  const total = analysis.share.reduce((a, s) => a + s.total, 0);
  const ca = analysis.share.reduce((a, s) => a + s.currentAffairs, 0);
  const caPct = pct(ca, total);
  return (
    <div>
      <p className="text-[0.9375rem]">
        {analysis.share.length > 1 ? `Across ${analysis.share.length} papers, ` : ""}
        <strong className="font-semibold">{fmtNum(100 - caPct)}%</strong> of questions were static GK and the syllabus;{" "}
        <strong className="font-semibold">{fmtNum(caPct)}%</strong> were current affairs. Static topics repay revision every
        year; current-affairs answers age, so focus on the last 12–18 months.
      </p>
      <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground" aria-label="Key">
        <li className="flex items-center gap-1.5">
          <span aria-hidden="true" className="inline-block size-3 rounded-sm bg-primary" /> Static GK &amp; syllabus
        </li>
        <li className="flex items-center gap-1.5">
          <span aria-hidden="true" className="inline-block size-3 rounded-sm bg-muted-foreground/45" /> Current affairs
        </li>
      </ul>
      <ul className="mt-2 space-y-2">
        {analysis.share.map((s) => {
          const st = pct(s.staticGk, s.total);
          return (
            <li key={s.year} className="grid grid-cols-[3rem_minmax(0,1fr)_6.5rem] items-center gap-3 text-sm">
              <span className="tabular-nums text-muted-foreground">{s.year}</span>
              <span className="flex h-3 gap-0.5" aria-hidden="true">
                {s.staticGk > 0 && <span className="rounded-sm bg-primary" style={{ width: `${st}%` }} />}
                {s.currentAffairs > 0 && <span className="flex-1 rounded-sm bg-muted-foreground/45" />}
              </span>
              <span className="text-right tabular-nums">
                {fmtNum(st)}% · {fmtNum(Math.round((100 - st) * 10) / 10)}%
                <span className="sr-only"> static GK, current affairs</span>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** The 10 topics asked most often (by total questions), with practice links. */
export function TopTopics({ analysis, limit = 10 }: { analysis: PyqAnalysis; limit?: number }) {
  const top = [...analysis.topics].sort((a, b) => b.total - a.total || b.avgPct - a.avgPct).slice(0, limit);
  const max = Math.max(1, ...top.map((t) => t.total));
  const n = analysis.years.length;
  return (
    <ol className="divide-y rounded-xl border bg-card">
      {top.map((t, i) => (
        <li key={t.id} className="grid grid-cols-[1.5rem_minmax(0,1fr)_auto] items-center gap-3 px-3 py-2.5 sm:px-4">
          <span className="text-sm text-muted-foreground tabular-nums">{i + 1}</span>
          <span className="min-w-0">
            {t.href ? (
              <Link href={t.href} className="font-medium hover:text-primary hover:underline">
                {t.title}
              </Link>
            ) : (
              <span className="font-medium">{t.title}</span>
            )}
            <span className="mt-1 block h-1.5 rounded-full bg-muted" aria-hidden="true">
              <span className="block h-full rounded-full bg-primary" style={{ width: `${(t.total / max) * 100}%` }} />
            </span>
          </span>
          <span className="text-right text-sm tabular-nums">
            <span className="font-semibold">{t.total}</span> Q
            <span className="block text-xs text-muted-foreground">
              {n > 1 ? `${t.yearsAsked}/${n} papers · ` : ""}
              {fmtNum(t.avgPct)}%
            </span>
          </span>
        </li>
      ))}
    </ol>
  );
}
