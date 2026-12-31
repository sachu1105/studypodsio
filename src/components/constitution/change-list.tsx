import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { changeName } from "@/lib/constitution";
import { amendmentHref } from "@/lib/constitution/href";
import type { Change } from "@/lib/constitution/types";

const fmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
export const formatDay = (iso: string) => fmt.format(new Date(`${iso}T00:00:00Z`));

/** Changes to an Article, oldest first, with everything one Act did under one heading. */
export function ChangeList({ changes }: { changes: Change[] }) {
  const groups: { name: string; n: number | null; items: Change[] }[] = [];
  for (const c of changes) {
    const name = changeName(c);
    const g = groups.find((x) => x.name === name);
    if (g) g.items.push(c);
    else groups.push({ name, n: c.n, items: [c] });
  }
  return (
    <ol className="divide-y rounded-2xl border bg-card">
      {groups.map((g) => {
        const dates = [...new Set(g.items.map((c) => (c.wef ? `In force from ${formatDay(c.wef)}` : c.when ? c.when[0].toUpperCase() + c.when.slice(1) : "")).filter(Boolean))];
        const lines = [...new Set(g.items.map((c) => c.d))];
        return (
          <li key={g.name} className="grid gap-x-6 gap-y-2 px-4 py-4 sm:grid-cols-[13rem_1fr] sm:px-5">
            <div>
              <p className="font-medium">
                {g.n ? (
                  <Link href={amendmentHref(g.n)} className="underline-offset-4 hover:text-primary hover:underline">
                    {g.name}
                  </Link>
                ) : (
                  g.name
                )}
              </p>
              {dates.map((d) => (
                <p key={d} className="mt-0.5 text-sm text-muted-foreground">{d}</p>
              ))}
              {g.items.some((c) => c.struck) && <Badge className="mt-2">Struck down by the Supreme Court</Badge>}
            </div>
            {lines.length === 1 ? (
              <p className="min-w-0 break-words">{lines[0]}</p>
            ) : (
              <ul className="min-w-0 list-disc space-y-1 pl-4 break-words marker:text-muted-foreground">
                {lines.map((d) => (
                  <li key={d}>{d}</li>
                ))}
              </ul>
            )}
          </li>
        );
      })}
    </ol>
  );
}
