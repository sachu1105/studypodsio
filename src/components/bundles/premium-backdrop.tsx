import type { CSSProperties } from "react";
import { LOOK_COLORS, type LookAnimation, type LookColor } from "@/lib/bundle-look";
import { cn } from "@/lib/utils";

/** Colours for everything inside a pack's panel. Put on the panel itself; without it the original lime shows. */
export const lookStyle = (color: LookColor) =>
  ({ "--look-dark": LOOK_COLORS[color].dark, "--look-accent": LOOK_COLORS[color].accent }) as CSSProperties;

export const LOOK_BG = "bg-[var(--look-dark,#052616)]";
export const LOOK_ACCENT = "text-[var(--look-accent,oklch(0.9_0.15_120))]";

/** Glass chip that stays legible on the bright part of the mesh. */
export const MESH_CHIP = "bg-[var(--look-dark,#052616)]/35 text-white ring-1 ring-white/25 backdrop-blur-md";

/**
 * Colour mesh for compact premium cards: a bright hotspot in the top-right corner melting into a dark
 * bottom-left, where the text and buttons sit. Put inside a `relative isolate overflow-hidden` element.
 */
export function PremiumMesh({ className, color = "lime", animation = "glow" }: { className?: string; color?: LookColor; animation?: LookAnimation }) {
  const c = LOOK_COLORS[color];
  return (
    <div aria-hidden="true" className={cn("pointer-events-none absolute inset-0 -z-10", className)}>
      <div
        className="absolute inset-0"
        style={{ background: `linear-gradient(210deg, ${c.from} 0%, ${c.mid} 32%, ${c.deep} 62%, ${c.dark} 100%)` }}
      />
      {/* the bright hotspot */}
      <div
        className={cn(
          "absolute -top-24 -right-16 h-56 w-80 rounded-full opacity-55 blur-3xl",
          animation === "glow" && "motion-safe:animate-[pulse_6s_ease-in-out_infinite]",
          // Turning around a point left of itself carries the colour in and out of view.
          animation === "drift" && "origin-[35%_65%] motion-safe:animate-[spin_18s_linear_infinite]",
        )}
        style={{ background: c.glow }}
      />
      <div className="absolute -top-10 right-6 h-24 w-40 rounded-full bg-white opacity-25 blur-2xl" />
      {/* diagonal light band, like a sheen across glass */}
      {animation === "shine" ? (
        <div
          className="absolute inset-y-0 left-0 w-[400%] motion-safe:animate-[marquee_9s_linear_infinite_reverse]"
          style={{
            background:
              "linear-gradient(110deg, transparent 42%, rgb(255 255 255 / 0.16) 50%, transparent 58%) 0 0 / 50% 100% repeat-x",
          }}
        />
      ) : (
        <div
          className="absolute inset-0"
          style={{ background: "linear-gradient(120deg, transparent 35%, rgb(255 255 255 / 0.07) 52%, transparent 68%)" }}
        />
      )}
      {/* deepen the bottom-left so white text keeps its contrast */}
      <div
        className="absolute inset-0"
        style={{ background: `radial-gradient(70% 90% at 0% 100%, color-mix(in srgb, ${c.dark} 80%, transparent), transparent 70%)` }}
      />
    </div>
  );
}
