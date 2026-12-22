"use client";

import { useEffect, useId, useRef } from "react";
import { cn } from "@/lib/utils";
import { type LengthBand, lengthBand } from "./length";

/*
 * Shared pieces of the writing screens: the live word meter and the auto-growing answer box.
 */

export { lengthBand, type LengthBand };

const BAND_TEXT: Record<LengthBand, string> = {
  none: "",
  short: "Keep going",
  good: "Good length",
  over: "Slightly over the limit",
  "far-over": "Over the limit",
};

export function WordMeter({ words, limit, id, className }: { words: number; limit: number | null; id?: string; className?: string }) {
  const band = lengthBand(words, limit);
  const pct = limit ? Math.min(100, (words / limit) * 100) : 0;
  return (
    <div id={id} className={cn("text-sm", className)}>
      <div className="flex items-baseline justify-between gap-3">
        <p
          className={cn(
            "font-medium tabular-nums",
            band === "good" && "text-success-soft-foreground",
            band === "over" && "text-warning-soft-foreground",
            band === "far-over" && "text-danger-soft-foreground",
          )}
        >
          {words} {limit ? `/ ${limit} ` : ""}word{words === 1 && !limit ? "" : "s"}
        </p>
        {band !== "none" && (
          // Only the band is announced, not every keystroke.
          <p aria-live="polite" className="text-muted-foreground">
            {BAND_TEXT[band]}
          </p>
        )}
      </div>
      {limit && (
        <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-muted" aria-hidden="true">
          <div
            className={cn(
              "h-full rounded-full transition-[width]",
              band === "short" && "bg-muted-foreground/50",
              band === "good" && "bg-success",
              band === "over" && "bg-warning-soft-foreground",
              band === "far-over" && "bg-danger",
            )}
            style={{ width: `${pct}%` }}
          />
        </div>
      )}
    </div>
  );
}

/** A plain textarea that grows with its content (no inner scrollbar), for long answers. */
export function AnswerBox({
  value,
  onChange,
  label,
  describedBy,
  disabled,
  autoFocus,
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  label: string;
  describedBy?: string;
  disabled?: boolean;
  autoFocus?: boolean;
  className?: string;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const id = useId();
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight + 2}px`;
  }, [value]);
  return (
    <>
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <textarea
        id={id}
        ref={ref}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-describedby={describedBy}
        disabled={disabled}
        autoFocus={autoFocus}
        spellCheck
        autoCapitalize="sentences"
        placeholder="Start writing your answer here…"
        className={cn(
          "block min-h-[16rem] w-full resize-none rounded-xl border bg-card px-4 py-3 text-base leading-relaxed",
          "placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 focus-visible:outline-none",
          "disabled:opacity-70",
          className,
        )}
      />
    </>
  );
}

export function formatClock(ms: number) {
  const t = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const sec = t % 60;
  const mm = String(m).padStart(h ? 2 : 1, "0");
  return `${h ? `${h}:` : ""}${mm}:${String(sec).padStart(2, "0")}`;
}

/** Device backup of unsaved text, so nothing is lost offline or on a crash. */
export const localDraft = {
  read(key: string): { text: string; at: number } | null {
    try {
      const raw = localStorage.getItem(key);
      return raw ? (JSON.parse(raw) as { text: string; at: number }) : null;
    } catch {
      return null;
    }
  },
  write(key: string, text: string) {
    try {
      localStorage.setItem(key, JSON.stringify({ text, at: Date.now() }));
    } catch {
      /* storage full or blocked: the server copy still works */
    }
  },
  clear(key: string) {
    try {
      localStorage.removeItem(key);
    } catch {
      /* ignore */
    }
  },
};
