"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { RubricPoint } from "@/db/schema";
import { saveSelfScore } from "@/lib/actions/descriptive";
import { cn, fmtNum } from "@/lib/utils";

/** Tick the marking points your answer covers; their marks are your self-score. */
export function SelfScore({
  answerId,
  rubric,
  maxMarks,
  initialChecks,
  initialScore,
}: {
  answerId: string;
  rubric: RubricPoint[];
  maxMarks: number;
  initialChecks: number[];
  initialScore: number | null;
}) {
  const [checks, setChecks] = useState<number[]>(initialChecks);
  const [saved, setSaved] = useState<number | null>(initialScore);
  const [savedChecks, setSavedChecks] = useState(initialChecks.join(","));
  const [pending, start] = useTransition();
  const router = useRouter();

  const total = Math.min(
    maxMarks,
    checks.reduce((a, i) => a + Number(rubric[i]?.marks ?? 0), 0),
  );
  const rubricTotal = rubric.reduce((a, r) => a + Number(r.marks), 0);
  const changed = [...checks].sort((a, b) => a - b).join(",") !== savedChecks;

  if (!rubric.length) {
    return <p className="text-sm text-muted-foreground">No marking points for this question yet. Compare your answer with the model answer.</p>;
  }

  function save() {
    start(async () => {
      const res = await saveSelfScore({ answerId, checks });
      if (!res.ok) return void toast.error(res.error);
      setSaved(res.selfScore);
      setSavedChecks([...checks].sort((a, b) => a - b).join(","));
      toast.success(`Saved: ${fmtNum(res.selfScore)} / ${fmtNum(maxMarks)}`);
      router.refresh();
    });
  }

  return (
    <fieldset>
      <legend className="font-medium">Score yourself</legend>
      <p className="mt-1 text-sm text-muted-foreground">Tick each point your answer covers. Be honest; this is for you.</p>
      <ul className="mt-3 divide-y rounded-xl border">
        {rubric.map((r, i) => {
          const on = checks.includes(i);
          return (
            <li key={i}>
              <label className="flex cursor-pointer items-start gap-3 p-3 hover:bg-muted/60">
                <input
                  type="checkbox"
                  checked={on}
                  onChange={() => setChecks(on ? checks.filter((c) => c !== i) : [...checks, i])}
                  className="mt-0.5 size-5 shrink-0 rounded accent-[var(--primary)]"
                />
                <span className="flex-1 text-sm leading-relaxed">{r.point}</span>
                <span className={cn("shrink-0 text-sm font-semibold tabular-nums", on ? "text-foreground" : "text-muted-foreground")}>
                  {fmtNum(Number(r.marks))}
                </span>
              </label>
            </li>
          );
        })}
      </ul>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm">
          Your score:{" "}
          <strong className="text-lg tabular-nums" aria-live="polite">
            {fmtNum(total)} / {fmtNum(maxMarks)}
          </strong>
          {rubricTotal !== maxMarks && (
            <span className="ml-2 text-xs text-muted-foreground">(points add up to {fmtNum(rubricTotal)})</span>
          )}
        </p>
        <Button onClick={save} disabled={pending || (!changed && saved !== null)} variant={changed || saved === null ? "primary" : "outline"}>
          {saved !== null && !changed ? (
            <>
              <Check /> Saved
            </>
          ) : pending ? (
            "Saving…"
          ) : (
            "Save my score"
          )}
        </Button>
      </div>
    </fieldset>
  );
}
