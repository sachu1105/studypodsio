import Link from "next/link";
import { articleHref } from "@/lib/constitution/href";

export function ArticleChips({ ids }: { ids: string[] }) {
  return (
    <ul aria-label="Articles" className="flex flex-wrap gap-2">
      {ids.map((id) => (
        <li key={id}>
          <Link
            href={articleHref(id)}
            prefetch={false}
            className="inline-flex h-8 min-w-10 items-center justify-center rounded-full bg-muted px-3 text-sm font-medium tabular-nums transition-colors hover:bg-primary-soft hover:text-primary-soft-foreground"
          >
            <span className="sr-only">Article </span>
            {id}
          </Link>
        </li>
      ))}
    </ul>
  );
}
