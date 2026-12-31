import Link from "next/link";
import { Lightbulb } from "lucide-react";
import { articleHref } from "@/lib/constitution/href";
import type { MixUp } from "@/lib/constitution/memory";
import { cn } from "@/lib/utils";

/** Articles people confuse, side by side, with a way to keep them apart. `current` is highlighted. */
export function MixUpCard({ mix, current }: { mix: MixUp; current?: string }) {
  return (
    <div className="flex h-full flex-col rounded-2xl border bg-card p-5">
      <h3 className="font-semibold">{mix.title}</h3>
      <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-3">
        {mix.items.map(([id, label]) => (
          <li key={id}>
            <Link href={articleHref(id)} className="group block rounded-lg" aria-current={id === current ? "page" : undefined}>
              <span className={cn("block font-display text-2xl leading-none font-semibold tabular-nums transition-colors group-hover:text-primary", id === current && "text-primary")}>
                <span className="sr-only">Article </span>
                {id}
              </span>
              <span className="mt-1.5 block text-sm text-muted-foreground">{label}</span>
            </Link>
          </li>
        ))}
      </ul>
      <p className="mt-auto flex gap-2.5 pt-5 text-[0.9375rem] text-pretty">
        <Lightbulb className="mt-1 size-4 shrink-0 text-primary" aria-hidden="true" />
        <span>{mix.trick}</span>
      </p>
    </div>
  );
}
