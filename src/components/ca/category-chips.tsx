import Link from "next/link";
import { CA_CATEGORY_ICONS } from "@/components/ca/category-icon";
import { TopicLink } from "@/components/ca/topic-link";
import { CA_CATEGORIES, CA_CATEGORY_LABELS, type CaCategoryKey } from "@/lib/ca/constants";
import { cn } from "@/lib/utils";

/**
 * A scrollable row of category links with icons. `rail`: from lg up, a plain list down the side instead.
 * `href` builds the link for a category (undefined = all).
 * `available`: only show these categories (e.g. the ones that have stories); the active one is always shown.
 */
export function CategoryChips({
  active,
  href,
  available,
  label = "Filter by category",
  rail = false,
  className,
}: {
  active?: CaCategoryKey;
  href: (category?: CaCategoryKey) => string;
  available?: readonly CaCategoryKey[];
  label?: string;
  rail?: boolean;
  className?: string;
}) {
  const shown = CA_CATEGORIES.filter((c) => !available || available.includes(c) || c === active);
  const chips: { key?: CaCategoryKey; label: string }[] = [
    { label: "All" },
    ...shown.map((c) => ({ key: c, label: CA_CATEGORY_LABELS[c] })),
  ];
  return (
    <nav aria-label={label} className={cn("relative -mx-4 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0", rail && "lg:overflow-visible", className)}>
      {rail && <p className="mb-2 hidden px-3 font-medium lg:block">Topics</p>}
      <ul className={cn("flex w-max gap-1.5 pb-1 sm:w-auto sm:flex-wrap", rail && "lg:flex-col lg:gap-0 lg:pb-0")}>
        {chips.map((c) => {
          const on = c.key === active;
          const Item = rail ? TopicLink : Link;
          const Icon = c.key ? CA_CATEGORY_ICONS[c.key] : null;
          return (
            <li key={c.label}>
              <Item
                href={href(c.key)}
                aria-current={on ? "page" : undefined}
                scroll={false}
                className={cn(
                  "inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium whitespace-nowrap transition-colors",
                  on
                    ? "bg-primary text-primary-foreground"
                    : "border bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground",
                  rail && "lg:flex lg:gap-2.5 lg:rounded-lg lg:px-3",
                  rail && (on ? "lg:bg-primary-soft lg:text-primary-soft-foreground" : "lg:border-0 lg:bg-transparent lg:hover:bg-muted"),
                )}
              >
                {Icon && <Icon className="size-4" aria-hidden="true" />}
                {c.label}
              </Item>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
