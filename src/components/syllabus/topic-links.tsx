import Link from "next/link";
import { ArrowRight, ExternalLink } from "lucide-react";
import type { TopicLink } from "@/lib/topic-links";
import { cn } from "@/lib/utils";

/** Related pages an admin chose for a topic. Another site opens in a new tab. */
export function TopicLinks({ links, topicTitle, className }: { links: TopicLink[]; topicTitle: string; className?: string }) {
  if (!links.length) return null;
  const style =
    "group/link inline-flex min-h-10 items-center gap-1.5 rounded-full bg-primary-soft px-4 py-1.5 text-sm font-medium text-primary-soft-foreground transition-colors hover:bg-primary hover:text-primary-foreground";
  return (
    <ul aria-label={`More on ${topicTitle}`} className={cn("flex flex-wrap gap-2", className)}>
      {links.map((l) => (
        <li key={`${l.href} ${l.label}`}>
          {l.href.startsWith("/") ? (
            <Link href={l.href} className={style}>
              {l.label}
              <ArrowRight className="size-4 shrink-0 transition-transform group-hover/link:translate-x-0.5" aria-hidden="true" />
            </Link>
          ) : (
            <a href={l.href} target="_blank" rel="noopener noreferrer" className={style}>
              {l.label}
              <ExternalLink className="size-3.5 shrink-0" aria-hidden="true" />
              <span className="sr-only">(opens in a new tab)</span>
            </a>
          )}
        </li>
      ))}
    </ul>
  );
}
