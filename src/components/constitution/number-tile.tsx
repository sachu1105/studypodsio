import { cn } from "@/lib/utils";

/** The Article number, always shown the same way so the eye learns it. */
export function NumberTile({ children, size = "md", muted, className }: { children: string; size?: "sm" | "md" | "lg"; muted?: boolean; className?: string }) {
  const long = children.length > 4;
  return (
    <span
      className={cn(
        "inline-grid shrink-0 place-items-center rounded-2xl font-display font-semibold tracking-tight tabular-nums",
        muted ? "bg-muted text-muted-foreground" : "bg-primary-soft text-primary-soft-foreground",
        size === "sm" && ["h-10 min-w-12 rounded-xl px-2", long ? "text-sm" : "text-base"],
        size === "md" && ["h-14 min-w-16 px-2.5", long ? "text-base" : "text-xl"],
        size === "lg" && ["h-20 min-w-24 px-4 sm:h-24 sm:min-w-28", long ? "text-2xl sm:text-3xl" : "text-4xl sm:text-5xl"],
        className,
      )}
    >
      {children}
    </span>
  );
}
