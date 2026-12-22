"use client";

import { Check, ChevronsUpDown, Search } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/utils";

/** localStorage key: the topic last used in the question editor or paste import. */
export const LAST_TOPIC_KEY = "studypods.admin.lastTopic";

export type TopicChoice = {
  id: string;
  slug: string;
  title: string;
  subjectId: string;
  subjectSlug: string;
  subjectName: string;
  isPublished?: boolean;
};

const norm = (s: string) => s.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9ഀ-ൿ]+/g, " ").trim();

/**
 * Searchable topic picker (WAI-ARIA combobox with a listbox popup). Type to filter by topic or subject,
 * arrows to move, Enter to choose, Escape to close.
 */
export function TopicCombobox({
  topics,
  value,
  onChange,
  id,
  invalid,
  placeholder = "Search topics…",
  className,
  "aria-describedby": describedBy,
  "aria-label": ariaLabel,
}: {
  topics: TopicChoice[];
  value: string | null;
  onChange: (topic: TopicChoice) => void;
  id?: string;
  invalid?: boolean;
  placeholder?: string;
  className?: string;
  "aria-describedby"?: string;
  "aria-label"?: string;
}) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const listId = `${inputId}-list`;
  const selected = topics.find((t) => t.id === value) ?? null;
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const wrapRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  const results = useMemo(() => {
    const q = norm(query);
    if (!q) return topics;
    const words = q.split(" ");
    return topics.filter((t) => {
      const hay = `${norm(t.title)} ${norm(t.subjectName)} ${t.slug}`;
      return words.every((w) => hay.includes(w));
    });
  }, [topics, query]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);

  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active, open]);

  function choose(t: TopicChoice) {
    onChange(t);
    setOpen(false);
    setQuery("");
  }

  function openList() {
    setOpen(true);
    setActive(Math.max(0, selected ? results.findIndex((t) => t.id === selected.id) : 0));
  }

  const display = open ? query : selected ? `${selected.subjectName} › ${selected.title}` : "";

  return (
    <div ref={wrapRef} className={cn("relative", className)}>
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <input
          ref={inputRef}
          id={inputId}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-label={ariaLabel}
          aria-activedescendant={open && results[active] ? `${listId}-${results[active].id}` : undefined}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          autoComplete="off"
          placeholder={selected && !open ? undefined : placeholder}
          value={display}
          onFocus={openList}
          onClick={() => !open && openList()}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
            setOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              if (!open) openList();
              else setActive((a) => Math.min(results.length - 1, a + 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((a) => Math.max(0, a - 1));
            } else if (e.key === "Enter" && open) {
              // Don't submit the form while choosing; Ctrl+Enter still reaches the form's shortcut.
              if (e.ctrlKey || e.metaKey) return;
              e.preventDefault();
              if (results[active]) choose(results[active]);
            } else if (e.key === "Escape" && open) {
              e.preventDefault();
              setOpen(false);
              setQuery("");
            } else if (e.key === "Tab" && open) {
              setOpen(false);
              setQuery("");
            }
          }}
          className={cn(
            "flex h-11 w-full rounded-lg border border-input bg-card pr-9 pl-9 text-base text-foreground placeholder:text-muted-foreground/80",
            "focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/20 focus-visible:outline-none aria-invalid:border-danger",
          )}
        />
        <ChevronsUpDown className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
      </div>
      {open && (
        <ul
          ref={listRef}
          id={listId}
          role="listbox"
          aria-label="Topics"
          className="absolute z-50 mt-1 max-h-72 w-full overflow-y-auto rounded-lg border bg-popover p-1 text-popover-foreground shadow-lg"
        >
          {results.length === 0 && <li className="px-3 py-2 text-sm text-muted-foreground">No topic matches “{query}”.</li>}
          {results.map((t, i) => {
            const newSubject = i === 0 || results[i - 1].subjectId !== t.subjectId;
            return (
              <li key={t.id} role="presentation">
                {newSubject && (
                  <p aria-hidden="true" className="px-3 pt-2 pb-1 text-[0.6875rem] font-semibold tracking-wide text-muted-foreground uppercase">
                    {t.subjectName}
                  </p>
                )}
                <div
                  id={`${listId}-${t.id}`}
                  role="option"
                  aria-selected={t.id === value}
                  data-index={i}
                  onPointerDown={(e) => e.preventDefault()}
                  onClick={() => choose(t)}
                  onPointerMove={() => setActive(i)}
                  className={cn(
                    "flex cursor-pointer items-center justify-between gap-2 rounded-md px-3 py-2 text-sm",
                    i === active && "bg-muted",
                  )}
                >
                  <span>
                    <span className="sr-only">{t.subjectName} › </span>
                    {t.title}
                    {t.isPublished === false && <span className="ml-2 text-xs text-muted-foreground">(hidden)</span>}
                  </span>
                  {t.id === value && <Check className="size-4 text-primary" aria-hidden="true" />}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
