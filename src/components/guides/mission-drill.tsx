"use client";

import { useCallback } from "react";
import { ChoiceDrill, pickRound, shuffle, type DrillQuestion } from "@/components/drill/choice-drill";
import { type Area, type Entry } from "@/lib/guides/space/types";

/** "Which mission is this?" Wrong options are of the same type first, then whatever is closest in the list. */
export function MissionDrill({ area, entries }: { area: Area; entries: Entry[] }) {
  const makeRound = useCallback(
    (missed: string[]): DrillQuestion[] => {
      const pool = entries.filter((e) => e.clue);
      return pickRound(pool, missed).map((e) => {
        const at = entries.indexOf(e);
        const others = entries.filter((o) => o !== e);
        const near = others.filter((o) => Math.abs(entries.indexOf(o) - at) <= 4);
        // Same family ("Chandrayaan-1" and "Chandrayaan-2") is what people really confuse.
        const family = others.filter((o) => o.name.split(/[-\s]/)[0] === e.name.split(/[-\s]/)[0]);
        const sameKind = area === "missiles" ? others.filter((o) => o.kind === e.kind) : [];
        const wrong = [...new Set([...shuffle(family).slice(0, 2), ...shuffle(sameKind).slice(0, 1), ...shuffle(near), ...shuffle(others)])].slice(0, 3);
        return {
          id: e.id,
          clue: e.clue,
          options: shuffle([e, ...wrong]).map((o) => ({ id: o.id, label: o.name })),
          title: e.name,
          tip: e.remember,
          href: `#${e.id}`,
        };
      });
    },
    [area, entries],
  );
  return (
    <ChoiceDrill
      title={area === "space" ? "Which mission is this?" : "Which missile is this?"}
      text="Ten quick questions. The ones you miss come back next time."
      storageKey={`studypods.${area}.missed`}
      makeRound={makeRound}
      answer={(q, right) => (right ? "Correct." : `It's ${q.title}.`)}
    />
  );
}
