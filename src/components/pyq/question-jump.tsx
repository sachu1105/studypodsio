"use client";

import { ChevronDown } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogTrigger, SheetContent } from "@/components/ui/dialog";
import { questionAnchor } from "@/lib/pyq-href";
import { cn } from "@/lib/utils";

/** The paper's subjects in order, with their question numbers. */
type Group = { key: string; name: string; numbers: number[] };

/** The question now under the sticky bar. */
function useCurrentQuestion(groups: Group[]) {
  const [current, setCurrent] = useState(groups[0]?.numbers[0]);
  useEffect(() => {
    const byEl = new Map<Element, number>();
    const seen = new Set<number>();
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          const no = byEl.get(e.target)!;
          if (e.isIntersecting) seen.add(no);
          else seen.delete(no);
        }
        if (seen.size) setCurrent(Math.min(...seen));
      },
      // A band just below the header and the sticky bar.
      { rootMargin: "-150px 0px -60% 0px" },
    );
    for (const no of groups.flatMap((g) => g.numbers)) {
      const el = document.getElementById(questionAnchor(no));
      if (!el) continue;
      byEl.set(el, no);
      io.observe(el);
    }
    return () => io.disconnect();
  }, [groups]);
  return current;
}

function Numbers({ groups, current, onPick, size }: { groups: Group[]; current?: number; onPick?: (no: number, e: React.MouseEvent) => void; size: string }) {
  return (
    <div className="space-y-4">
      {groups.map((g) => (
        <section key={g.key}>
          <h3 className="mb-2 text-sm font-medium">
            {g.name} <span className="font-normal text-muted-foreground tabular-nums">{g.numbers.length}</span>
          </h3>
          <ol className={cn("grid gap-1.5", size)}>
            {g.numbers.map((no) => (
              <li key={no}>
                <a
                  href={`#${questionAnchor(no)}`}
                  aria-label={`Question ${no}`}
                  aria-current={no === current ? "location" : undefined}
                  onClick={onPick && ((e) => onPick(no, e))}
                  className={cn(
                    "flex items-center justify-center rounded-lg border text-sm tabular-nums transition-colors",
                    onPick ? "h-11" : "h-8",
                    no === current ? "border-primary bg-primary font-semibold text-primary-foreground" : "bg-card hover:border-primary/50 hover:bg-muted",
                  )}
                >
                  {no}
                </a>
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}

/** Computers: every question number beside the paper, always in view. */
export function QuestionPanel({ groups, className }: { groups: Group[]; className?: string }) {
  const current = useCurrentQuestion(groups);
  return (
    <nav aria-label="Questions in this paper" className={cn("sticky top-20 max-h-[calc(100dvh-6rem)] self-start overflow-y-auto rounded-2xl border bg-card p-4", className)}>
      <Numbers groups={groups} current={current} size="grid-cols-7" />
    </nav>
  );
}

/** Phones and tablets: "Q12 of 100" in the sticky bar, which opens the same numbers from the bottom of the screen. */
export function QuestionJump({ groups, className }: { groups: Group[]; className?: string }) {
  const current = useCurrentQuestion(groups);
  const [open, setOpen] = useState(false);
  const target = useRef<number | null>(null);
  const total = groups.reduce((n, g) => n + g.numbers.length, 0);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" size="sm" className={cn("gap-1 px-3 tabular-nums", className)} aria-label={`Question ${current} of ${total}. Go to another question`}>
          Q{current}
          <span className="text-muted-foreground">/{total}</span>
          <ChevronDown />
        </Button>
      </DialogTrigger>
      <SheetContent
        title="Go to a question"
        aria-describedby={undefined}
        onCloseAutoFocus={(e) => {
          // The page can only scroll once the sheet has let go of it.
          if (target.current === null) return;
          e.preventDefault();
          const id = questionAnchor(target.current);
          target.current = null;
          history.replaceState(history.state, "", `#${id}`);
          document.getElementById(id)?.scrollIntoView();
        }}
      >
        <Numbers
          groups={groups}
          current={current}
          size="grid-cols-[repeat(auto-fill,minmax(2.75rem,1fr))]"
          onPick={(no, e) => {
            e.preventDefault();
            target.current = no;
            setOpen(false);
          }}
        />
      </SheetContent>
    </Dialog>
  );
}
