"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

/** Contents list beside a long article (lg and up). Stays in view and marks the section being read. */
export function PageToc({ sections, className }: { sections: { id: string; label: string }[]; className?: string }) {
  const [current, setCurrent] = useState(sections[0]?.id);

  useEffect(() => {
    const update = () => {
      // The last section whose heading has passed the top of the screen (where a jump lands it, plus some slack).
      const passed = sections.filter((s) => (document.getElementById(s.id)?.getBoundingClientRect().top ?? Infinity) <= 140);
      setCurrent((passed.at(-1) ?? sections[0])?.id);
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [sections]);

  return (
    <nav aria-labelledby="page-toc-heading" className={cn("sticky top-24 self-start", className)}>
      <p id="page-toc-heading" className="px-3 font-semibold">
        On this page
      </p>
      <ul className="mt-3 space-y-1">
        {sections.map((s) => (
          <li key={s.id}>
            <a
              href={`#${s.id}`}
              aria-current={s.id === current ? "location" : undefined}
              className={cn(
                "block rounded-lg px-3 py-2 text-sm transition-colors",
                s.id === current
                  ? "bg-primary-soft font-medium text-primary-soft-foreground"
                  : "text-muted-foreground hover:bg-subtle hover:text-foreground",
              )}
            >
              {s.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
