import { AlertTriangle, CheckCircle2, CircleAlert, CircleDashed, Loader2, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";

// ── Formatting ────────────────────────────────────────────────────────────────

const num = new Intl.NumberFormat("en-IN");

export function formatNumber(n: number) {
  return num.format(n);
}

/** Binary units, as Supabase reports them (1 GB = 1024 MB). */
export function formatBytes(bytes: number, digits = 1) {
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let v = bytes / 1024;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v >= 100 ? Math.round(v) : v.toFixed(digits).replace(/\.0$/, "")} ${units[i]}`;
}

export function formatPercent(fraction: number) {
  const p = fraction * 100;
  if (p === 0) return "0%";
  if (p > 0 && p < 0.1) return "<0.1%";
  return `${p < 10 ? p.toFixed(1) : Math.round(p)}%`;
}

const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

export function timeAgo(from: Date | number, now = Date.now()) {
  const secs = Math.round((new Date(from).getTime() - now) / 1000);
  const abs = Math.abs(secs);
  if (abs < 60) return rtf.format(secs, "second");
  if (abs < 3600) return rtf.format(Math.round(secs / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(secs / 3600), "hour");
  if (abs < 86400 * 30) return rtf.format(Math.round(secs / 86400), "day");
  return rtf.format(Math.round(secs / (86400 * 30)), "month");
}

// ── Levels: how full something is ─────────────────────────────────────────────

export type Level = "ok" | "warn" | "full";

export function levelOf(fraction: number): Level {
  if (fraction >= 0.9) return "full";
  if (fraction >= 0.75) return "warn";
  return "ok";
}

const levelText: Record<Level, string> = { ok: "Healthy", warn: "Getting full", full: "Almost full" };

export function LevelBadge({ level, label }: { level: Level; label?: string }) {
  const Icon = level === "ok" ? CheckCircle2 : level === "warn" ? AlertTriangle : CircleAlert;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap",
        level === "ok" && "bg-success-soft text-success-soft-foreground",
        level === "warn" && "bg-review-soft text-review-soft-foreground",
        level === "full" && "bg-danger-soft text-danger-soft-foreground",
      )}
    >
      <Icon className="size-3.5" aria-hidden="true" />
      {label ?? levelText[level]}
    </span>
  );
}

/** A used/limit bar. The fill carries the level; the track is a lighter step of the same colour. */
export function Meter({ fraction, label, className }: { fraction: number; label: string; className?: string }) {
  const level = levelOf(fraction);
  const pct = Math.min(100, Math.max(0, fraction * 100));
  return (
    <div
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(pct * 10) / 10}
      aria-valuetext={`${formatPercent(fraction)} used`}
      className={cn(
        "h-2.5 w-full overflow-hidden rounded-full",
        level === "ok" && "bg-primary-soft",
        level === "warn" && "bg-review-soft",
        level === "full" && "bg-danger-soft",
        className,
      )}
    >
      <div
        className={cn(
          "h-full rounded-full transition-[width] duration-700",
          level === "ok" && "bg-linear-to-r from-ink-from to-ink-to",
          level === "warn" && "bg-review",
          level === "full" && "bg-danger",
        )}
        style={{ width: pct === 0 ? 0 : `max(0.5rem, ${pct}%)` }}
      />
    </div>
  );
}

export function MeterCard({
  icon: Icon,
  title,
  used,
  limit,
  format,
  footnote,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  used: number | null;
  limit: number;
  format: (n: number) => string;
  footnote?: React.ReactNode;
}) {
  const fraction = used == null ? 0 : used / limit;
  return (
    <section className="flex flex-col rounded-2xl border bg-card p-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
          <span className="grid size-8 place-items-center rounded-lg bg-primary-soft text-primary-soft-foreground">
            <Icon className="size-4" aria-hidden="true" />
          </span>
          {title}
        </h2>
        {used != null && <LevelBadge level={levelOf(fraction)} />}
      </div>
      {used == null ? (
        <p className="mt-5 text-sm text-muted-foreground">Not available. The server couldn&apos;t read this.</p>
      ) : (
        <>
          <p className="mt-4 flex flex-wrap items-baseline gap-x-2">
            <span className="text-3xl font-semibold tracking-tight">{format(used)}</span>
            <span className="text-sm text-muted-foreground">of {format(limit)}</span>
          </p>
          <Meter fraction={fraction} label={`${title} used`} className="mt-4" />
          <p className="mt-2 flex justify-between gap-2 text-xs text-muted-foreground">
            <span>{formatPercent(fraction)} used</span>
            <span>{format(Math.max(0, limit - used))} left</span>
          </p>
        </>
      )}
      {footnote && (
        <div className="mt-auto pt-4">
          <p className="border-t pt-3 text-xs text-muted-foreground">{footnote}</p>
        </div>
      )}
    </section>
  );
}

export function StatTile({
  icon: Icon,
  label,
  value,
  sub,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: React.ReactNode;
  sub?: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border bg-card p-4">
      <dt className="flex items-center gap-2 text-sm text-muted-foreground">
        <Icon className="size-4" aria-hidden="true" />
        {label}
      </dt>
      <dd className="mt-1 text-2xl font-semibold tracking-tight">{value}</dd>
      {sub && <dd className="mt-0.5 text-xs text-muted-foreground">{sub}</dd>}
    </div>
  );
}

// ── Breakdown: one whole split into parts ─────────────────────────────────────

/** Categorical slots 1–3 (validated for colour-blind separation in both themes) plus a neutral for "the rest". */
const partColors = [
  "bg-[#257de0] dark:bg-[#338ced]",
  "bg-[#f47230] dark:bg-[#e76624]",
  "bg-[#00b894] dark:bg-[#00a888]",
  "bg-[#bcc3c0] dark:bg-[#59625f]",
];

export function Breakdown({ parts, label }: { parts: { name: string; hint: string; bytes: number }[]; label: string }) {
  const total = parts.reduce((a, p) => a + p.bytes, 0) || 1;
  const summary = parts.map((p) => `${p.name} ${formatBytes(p.bytes)} (${formatPercent(p.bytes / total)})`).join(", ");
  return (
    <div>
      <div role="img" aria-label={`${label}: ${summary}`} className="flex h-7 w-full gap-0.5">
        {parts.map((p, i) =>
          p.bytes > 0 ? (
            <div
              key={p.name}
              title={`${p.name}: ${formatBytes(p.bytes)} (${formatPercent(p.bytes / total)})`}
              className={cn("min-w-1 rounded-[4px] transition-opacity hover:opacity-80", partColors[i])}
              style={{ flexGrow: p.bytes, flexBasis: 0 }}
            />
          ) : null,
        )}
      </div>
      <ul className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-x-6 gap-y-3 sm:grid-cols-2">
        {parts.map((p, i) => (
          <li key={p.name} className="flex items-start gap-2.5">
            <span className={cn("mt-1 size-3 shrink-0 rounded-[3px]", partColors[i])} aria-hidden="true" />
            <span className="min-w-0 flex-1">
              <span className="flex items-baseline justify-between gap-2 text-sm">
                <span className="font-medium">{p.name}</span>
                <span className="tabular-nums">{formatBytes(p.bytes)}</span>
              </span>
              <span className="flex items-baseline justify-between gap-2 text-xs text-muted-foreground">
                <span className="truncate">{p.hint}</span>
                <span className="tabular-nums">{formatPercent(p.bytes / total)}</span>
              </span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** A thin bar for a row in a list, sized against the largest row. */
export function RowBar({ fraction }: { fraction: number }) {
  return (
    <div className="h-1 w-full rounded-full bg-muted" aria-hidden="true">
      <div className="h-full rounded-full bg-primary" style={{ width: fraction > 0 ? `max(0.25rem, ${fraction * 100}%)` : 0 }} />
    </div>
  );
}

// ── Deployments ───────────────────────────────────────────────────────────────

export function DeployState({ state }: { state: string }) {
  const s = state.toUpperCase();
  const [Icon, text, cls] =
    s === "READY"
      ? [CheckCircle2, "Ready", "bg-success-soft text-success-soft-foreground"]
      : s === "ERROR"
        ? [XCircle, "Failed", "bg-danger-soft text-danger-soft-foreground"]
        : s === "BUILDING" || s === "INITIALIZING" || s === "QUEUED"
          ? [Loader2, s === "QUEUED" ? "Queued" : "Building", "bg-review-soft text-review-soft-foreground"]
          : [CircleDashed, s === "CANCELED" ? "Cancelled" : s.toLowerCase(), "bg-muted text-muted-foreground"];
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap", cls)}>
      <Icon className={cn("size-3.5", Icon === Loader2 && "animate-spin")} aria-hidden="true" />
      {text}
    </span>
  );
}
