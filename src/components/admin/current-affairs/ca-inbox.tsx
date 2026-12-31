"use client";

import * as React from "react";
import Link from "next/link";
import { ExternalLink, PenLine, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { dismissRawItems } from "@/lib/actions/admin/current-affairs";
import { formatCaWeekday } from "@/lib/ca/constants";
import { cn } from "@/lib/utils";

export type InboxItem = {
  id: string;
  title: string;
  link: string | null;
  date: string;
  summary: string;
  source: string;
  lastError: string | null;
};

export function CaInbox({ items, total }: { items: InboxItem[]; total: number }) {
  const [selected, setSelected] = React.useState<Set<string>>(new Set());
  const [pending, start] = React.useTransition();
  const visible = new Set(items.map((i) => i.id));
  const chosen = [...selected].filter((id) => visible.has(id));

  const dismiss = (ids: string[]) =>
    start(async () => {
      const r = await dismissRawItems({ ids });
      if (r.ok) {
        toast.success(r.message);
        setSelected(new Set());
      } else toast.error(r.error);
    });

  if (items.length === 0) {
    return (
      <div className="rounded-xl border border-dashed p-10 text-center text-muted-foreground">
        The inbox is empty. New feed entries arrive after the morning run, or use{" "}
        <Link href="/admin/current-affairs/new" className="font-medium text-primary hover:underline">
          Add manually
        </Link>
        .
      </div>
    );
  }

  const groups: { date: string; items: InboxItem[] }[] = [];
  for (const item of items) {
    const g = groups.at(-1);
    if (g && g.date === item.date) g.items.push(item);
    else groups.push({ date: item.date, items: [item] });
  }

  return (
    <div className={cn(chosen.length > 0 && "pb-20")}>
      <div className="mb-3 flex flex-wrap items-center gap-3 text-sm">
        <label className="inline-flex items-center gap-2 font-medium">
          <input
            type="checkbox"
            className="size-4 accent-[var(--primary)]"
            checked={chosen.length === items.length}
            onChange={(e) => setSelected(e.target.checked ? new Set(items.map((i) => i.id)) : new Set())}
          />
          Select all on this page
        </label>
        <span className="text-muted-foreground">{total} waiting</span>
      </div>

      <div className="space-y-8">
        {groups.map((g) => (
          <section key={g.date} aria-labelledby={`inbox-${g.date}`}>
            <h2 id={`inbox-${g.date}`} className="mb-3 text-sm font-semibold text-muted-foreground">
              {formatCaWeekday(g.date)}
            </h2>
            <ul className="divide-y rounded-xl border bg-card">
              {g.items.map((item) => (
                <li key={item.id} className={cn("flex gap-3 p-3 sm:p-4", selected.has(item.id) && "bg-primary-soft/40")}>
                  <input
                    type="checkbox"
                    className="mt-1 size-4 shrink-0 accent-[var(--primary)]"
                    checked={selected.has(item.id)}
                    onChange={(e) =>
                      setSelected((prev) => {
                        const next = new Set(prev);
                        if (e.target.checked) next.add(item.id);
                        else next.delete(item.id);
                        return next;
                      })
                    }
                    aria-label={`Select “${item.title}”`}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium leading-snug">{item.title}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {item.source}
                      {item.link && (
                        <>
                          {" · "}
                          <a
                            href={item.link}
                            target="_blank"
                            rel="noopener noreferrer nofollow"
                            className="inline-flex items-center gap-0.5 text-primary hover:underline"
                          >
                            Original <ExternalLink className="size-3" aria-hidden="true" />
                            <span className="sr-only">(opens in a new tab)</span>
                          </a>
                        </>
                      )}
                    </p>
                    {item.summary && <p className="mt-1.5 line-clamp-3 text-sm text-muted-foreground">{item.summary}</p>}
                    {item.lastError && <p className="mt-1 text-xs text-danger-soft-foreground">AI error: {item.lastError}</p>}
                  </div>
                  <div className="flex shrink-0 flex-col gap-1.5 sm:flex-row sm:items-start">
                    <Button asChild size="sm">
                      <Link href={`/admin/current-affairs/new?raw=${item.id}`}>
                        <PenLine /> Write story
                      </Link>
                    </Button>
                    <Button size="sm" variant="ghost" disabled={pending} onClick={() => dismiss([item.id])}>
                      <X /> Dismiss
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      {chosen.length > 0 && (
        <div
          role="region"
          aria-label="Bulk actions"
          className="fixed inset-x-0 bottom-0 z-40 border-t bg-card/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-lg backdrop-blur lg:left-64"
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-auto text-sm font-medium">{chosen.length} selected</span>
            <Button size="sm" variant="outline" disabled={pending} onClick={() => dismiss(chosen)}>
              <X /> Dismiss selected
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>
              Clear
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
