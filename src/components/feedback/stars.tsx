import { Star } from "lucide-react";
import { cn } from "@/lib/utils";

/** A given rating, read-only. */
export function Stars({ rating, className }: { rating: number; className?: string }) {
  return (
    <span role="img" aria-label={`${rating} out of 5 stars`} className={cn("inline-flex gap-0.5", className)}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} className={cn("size-4", n <= rating ? "fill-review text-review" : "text-input")} />
      ))}
    </span>
  );
}
