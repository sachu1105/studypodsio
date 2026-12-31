import type { YearEdition } from "@/lib/ca/years";

export const DIAL_SIZE = 480;
const C = DIAL_SIZE / 2;
const INNER = 98;
const RING = 20;
const GAP = 3;

const point = (r: number, deg: number) => {
  const a = ((deg - 90) * Math.PI) / 180;
  // Rounded, so the server and the browser print the same path.
  return `${(C + r * Math.cos(a)).toFixed(2)} ${(C + r * Math.sin(a)).toFixed(2)}`;
};

/** One block of a ring: from angle `a` to `b`, between radius `r1` and `r2`. */
function block(r1: number, r2: number, a: number, b: number) {
  return `M${point(r2, a)}A${r2} ${r2} 0 0 1 ${point(r2, b)}L${point(r1, b)}A${r1} ${r1} 0 0 0 ${point(r1, a)}Z`;
}

/**
 * The year as a dial: twelve months clockwise from January, one block per story, coloured by topic. Decorative
 * for assistive tech; the month buttons and the story list say the same thing in words.
 */
export function DialArt({
  edition,
  month,
  onPick,
  className,
}: {
  edition: YearEdition;
  /** The picked month; the others fade. */
  month?: number | null;
  onPick?: (month: number) => void;
  className?: string;
}) {
  const months = Array.from({ length: 12 }, (_, i) =>
    edition.topics.flatMap((t) => t.stories.filter((s) => s.month === i + 1).map((s) => ({ id: s.id, tone: t.tone }))),
  );
  const rings = Math.max(5, ...months.map((m) => m.length));
  const step = Math.min(RING, 100 / rings);
  return (
    <svg viewBox={`0 0 ${DIAL_SIZE} ${DIAL_SIZE}`} aria-hidden="true" className={className}>
      {months.map((stories, i) => {
        const a = i * 30 - 14;
        const b = i * 30 + 14;
        return (
          <g
            key={i}
            onClick={onPick && (() => onPick(i + 1))}
            className="transition-opacity duration-300"
            style={{ opacity: month && month !== i + 1 ? 0.28 : 1, cursor: onPick ? "pointer" : undefined }}
          >
            <path d={block(INNER, INNER + step * rings, a, b)} fill="transparent" />
            {Array.from({ length: rings }, (_, r) => {
              const story = stories[r];
              return (
                <path
                  key={r}
                  d={block(INNER + r * step, INNER + (r + 1) * step - GAP, a, b)}
                  className={story ? "motion-safe:animate-year-block" : undefined}
                  style={{
                    fill: story ? `var(--year-${story.tone})` : "var(--year-track)",
                    animationDelay: `${i * 60 + r * 40}ms`,
                  }}
                />
              );
            })}
          </g>
        );
      })}
    </svg>
  );
}
