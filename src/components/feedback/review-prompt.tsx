"use client";

import { Star, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { RATING_LABELS } from "@/lib/feedback";
import { cn } from "@/lib/utils";

const SNOOZE_KEY = "sp-review-snooze-until";
const SNOOZE_DAYS = 30;

/**
 * "Finding StudyPods useful?" with five stars, shown after a finished paper (when the server says this student
 * hasn't rated lately). A star opens the letter page with that rating chosen; "Not now" hides it for 30 days.
 * Renders nothing until it has checked the snooze, so a snoozed student never sees it flash.
 */
export function ReviewPrompt({ className }: { className?: string }) {
  const [show, setShow] = useState(false);
  const [hovered, setHovered] = useState<number | null>(null);

  useEffect(() => {
    let until = 0;
    try {
      until = Number(localStorage.getItem(SNOOZE_KEY)) || 0;
    } catch {
      // Storage blocked (private mode): just show the card.
    }
    setShow(Date.now() > until);
  }, []);

  function snooze() {
    try {
      localStorage.setItem(SNOOZE_KEY, String(Date.now() + SNOOZE_DAYS * 24 * 60 * 60 * 1000));
    } catch {
      // Nothing to remember it in; hiding it for this visit is enough.
    }
    setShow(false);
  }

  if (!show) return null;

  return (
    <section
      aria-labelledby="review-prompt-heading"
      className={cn("flex flex-col gap-4 rounded-2xl border bg-card p-5 sm:flex-row sm:items-center sm:justify-between", className)}
    >
      <div className="min-w-0">
        <h2 id="review-prompt-heading" className="font-medium">
          Finding StudyPods useful?
        </h2>
        <p className="mt-0.5 text-sm text-muted-foreground">Rate it in one tap. It helps us decide what to build next.</p>
      </div>
      <div className="flex shrink-0 items-center gap-2 sm:gap-3">
        <ul className="flex items-center" onMouseLeave={() => setHovered(null)}>
          {RATING_LABELS.map((label, i) => {
            const n = i + 1;
            const lit = hovered !== null && n <= hovered;
            return (
              <li key={n}>
                <Link
                  href={`/feedback?rating=${n}`}
                  onClick={snooze}
                  onMouseEnter={() => setHovered(n)}
                  onFocus={() => setHovered(n)}
                  onBlur={() => setHovered(null)}
                  aria-label={`${n} out of 5: ${label}`}
                  title={label}
                  className="inline-flex size-10 items-center justify-center rounded-full hover:bg-muted sm:size-11"
                >
                  <Star
                    className={cn("size-7 transition-colors", lit ? "fill-review text-review" : "text-muted-foreground")}
                    aria-hidden="true"
                  />
                </Link>
              </li>
            );
          })}
        </ul>
        <button
          type="button"
          onClick={snooze}
          className="inline-flex h-9 items-center gap-1 rounded-full px-2.5 text-sm whitespace-nowrap text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <X className="size-4" aria-hidden="true" /> Not now
        </button>
      </div>
    </section>
  );
}
