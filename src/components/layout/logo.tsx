import { cn } from "@/lib/utils";

/** The StudyPods wordmark: display type only, with "Pods" in the action colour. */
export function Logo({ className }: { className?: string }) {
  return (
    <span
      className={cn("font-display text-[1.45rem] leading-none font-semibold tracking-[-0.035em] whitespace-nowrap", className)}
    >
      Study<span className="text-primary">Pods</span>
    </span>
  );
}
