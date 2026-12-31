import Link from "next/link";
import { formatWeekRange } from "@/lib/ca/constants";
import type { CaDigestSummary } from "@/lib/ca/queries";

const DAYS = ["M", "T", "W", "T", "F", "S", "S"];

/** The latest weekly digest on the current affairs page: the week's seven days as bars. */
export function WeekCard({ digest: d }: { digest: CaDigestSummary }) {
  const most = Math.max(1, ...d.days);
  return (
    <Link
      href={`/current-affairs/week/${d.slug}`}
      className="group block rounded-2xl bg-primary-soft p-5 text-primary-soft-foreground"
    >
      <span className="block text-sm">The week in one page</span>
      <span className="mt-0.5 block font-display text-xl leading-snug font-medium tracking-[-0.02em] text-foreground">
        {formatWeekRange(d.weekStart, d.weekEnd)}
      </span>
      <span className="mt-5 grid h-20 grid-cols-7 items-end gap-1.5" aria-hidden="true">
        {d.days.map((n, i) => (
          <span key={i} className="flex h-full flex-col justify-end gap-1 text-center text-xs">
            <span className="mx-auto block min-h-0.5 w-full max-w-5 rounded-[4px] bg-primary" style={{ height: `${(n / most) * 75}%` }} />
            {DAYS[i]}
          </span>
        ))}
      </span>
      <span className="mt-4 flex items-baseline justify-between gap-3 text-sm">
        <span className="font-medium underline decoration-current/30 underline-offset-4 group-hover:decoration-current">Open the digest</span>
        <span className="tabular-nums">
          {d.itemCount} {d.itemCount === 1 ? "story" : "stories"}
        </span>
      </span>
    </Link>
  );
}
