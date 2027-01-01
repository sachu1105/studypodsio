"use client";

import { useCallback } from "react";
import { useConstitutionIndex } from "@/components/constitution/use-index";
import { ChoiceDrill, pickRound, shuffle, type DrillQuestion } from "@/components/drill/choice-drill";

/** "Which Article is this?" Wrong options are the numbers people really confuse: twins and neighbours. */
export function NumberDrill() {
  const { index, failed, start } = useConstitutionIndex();

  const makeRound = useCallback(
    (missed: string[]): DrillQuestion[] | null => {
      if (!index) return null;
      const pool = index.filter((e) => e.kind === "article" && e.fav && !e.omitted);
      return pickRound(pool, missed).map((entry) => {
        const at = pool.indexOf(entry);
        const near = shuffle(pool.slice(Math.max(0, at - 5), at + 6).filter((e) => e !== entry)).map((e) => e.id);
        const twin = entry.twin && pool.some((e) => e.id === entry.twin) ? [entry.twin] : [];
        const wrong = [...new Set([...twin, ...near])].slice(0, 3);
        return {
          id: entry.id,
          clue: entry.gist,
          options: shuffle([entry.id, ...wrong]).map((id) => ({ id, label: id })),
          title: entry.title,
          tip: entry.tip,
          href: entry.href,
        };
      });
    },
    [index],
  );

  return (
    <ChoiceDrill
      title="Which Article is this?"
      text="Ten quick questions. The wrong options are the numbers people really confuse, and the ones you miss come back next time."
      storageKey="studypods.constitution.missed"
      makeRound={makeRound}
      failed={failed}
      onLoad={start}
      look="numbers"
      optionPrefix="Article"
      answer={(q, right) => `${right ? "Correct." : `It's ${q.id}.`} ${q.title}.`}
    />
  );
}
