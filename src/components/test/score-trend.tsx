/** Score % across attempts: one line, last point labelled. Static SVG (the attempt list below is the data view). */
export function ScoreTrend({ points }: { points: { score: number; max: number }[] }) {
  const pct = points.map((p) => (p.max ? Math.max(0, Math.min(100, (p.score / p.max) * 100)) : 0));
  const w = 320;
  const h = 72;
  const pad = 6;
  const x = (i: number) => pad + (pct.length === 1 ? (w - 2 * pad) / 2 : (i * (w - 2 * pad)) / (pct.length - 1));
  const y = (v: number) => h - pad - (v / 100) * (h - 2 * pad);
  const d = pct.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const last = pct.length - 1;
  const change = pct.length > 1 ? Math.round(pct[last] - pct[0]) : 0;
  return (
    <figure>
      <svg viewBox={`0 0 ${w} ${h}`} className="h-18 w-full" role="img" aria-label={`Score trend over ${pct.length} attempts: from ${Math.round(pct[0])}% to ${Math.round(pct[last])}%`}>
        <line x1={pad} x2={w - pad} y1={y(50)} y2={y(50)} className="stroke-border" strokeDasharray="3 3" />
        <path d={d} fill="none" className="stroke-primary" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        {pct.map((v, i) => (
          <circle key={i} cx={x(i)} cy={y(v)} r={i === last ? 4 : 2.5} className={i === last ? "fill-primary" : "fill-card stroke-primary"} strokeWidth={1.5} />
        ))}
      </svg>
      <figcaption className="mt-1 text-xs text-muted-foreground">
        Score % per attempt (dashed line: 50%).{" "}
        {pct.length > 1 && (change >= 0 ? `Up ${change} points since your first try.` : `Down ${-change} points since your first try.`)}
      </figcaption>
    </figure>
  );
}
