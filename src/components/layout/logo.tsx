import Image from "next/image";
import { cn } from "@/lib/utils";

/**
 * The StudyPods wordmark: display type only, with "Pods" in the action colour. `withMark` puts the SP app icon
 * (assets/brand) in front of it; the site header uses that, everywhere else shows the name alone.
 */
export function Logo({ className, withMark = false }: { className?: string; withMark?: boolean }) {
  const name = (
    <span
      className={cn("font-display text-[1.45rem] leading-none font-semibold tracking-[-0.035em] whitespace-nowrap", className)}
    >
      Study<span className="text-primary">Pods</span>
    </span>
  );
  if (!withMark) return name;
  return (
    <span className="inline-flex items-center gap-2">
      {/* Decorative: the name next to it (and the link's label) already says StudyPods. */}
      <Image src="/icons/icon-192.png" alt="" width={30} height={30} priority className="size-[30px] shrink-0" />
      {name}
    </span>
  );
}
