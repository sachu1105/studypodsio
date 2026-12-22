import { cn } from "@/lib/utils";

/** Glass chip that stays legible on the bright lime part of the mesh. */
export const MESH_CHIP = "bg-[#052616]/35 text-white ring-1 ring-white/25 backdrop-blur-md";

/**
 * Electric-lime mesh for compact premium cards: a lime hotspot in the top-right corner melting
 * through emerald into deep forest green at the bottom-left, where the text and buttons sit.
 * Put inside a `relative isolate overflow-hidden` element.
 */
export function PremiumMesh({ className }: { className?: string }) {
  return (
    <div aria-hidden="true" className={cn("pointer-events-none absolute inset-0 -z-10", className)}>
      <div
        className="absolute inset-0"
        style={{
          background: "linear-gradient(210deg, #8FD621 0%, #1E7F45 32%, #0B3D22 62%, #052616 100%)",
        }}
      />
      {/* lime hotspot, breathing slowly */}
      <div className="absolute -top-24 -right-16 h-56 w-80 rounded-full bg-[#DDF73A] opacity-55 blur-3xl motion-safe:animate-[pulse_6s_ease-in-out_infinite]" />
      <div className="absolute -top-10 right-6 h-24 w-40 rounded-full bg-[#F7FFD6] opacity-35 blur-2xl" />
      {/* diagonal light band, like a sheen across glass */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "linear-gradient(120deg, transparent 35%, rgb(255 255 255 / 0.07) 52%, transparent 68%)",
        }}
      />
      {/* deepen the bottom-left so white text keeps its contrast */}
      <div
        className="absolute inset-0"
        style={{
          background: "radial-gradient(70% 90% at 0% 100%, rgb(3 20 11 / 0.75), transparent 70%)",
        }}
      />
    </div>
  );
}
