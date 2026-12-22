import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Only allow same-origin relative redirects ("/foo"), never "//evil.com" or absolute URLs.
 */
export function safeNextPath(next: unknown, fallback = "/"): string {
  if (typeof next !== "string") return fallback;
  if (!next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  return next;
}

/** "General Knowledge & Current Affairs" → "general-knowledge-current-affairs". ASCII only; falls back to "item". */
export function slugify(text: string, max = 80) {
  const slug = text
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, max)
    .replace(/-+$/g, "");
  return slug || "item";
}

/** Words in a written answer (Malayalam included: anything separated by whitespace). */
export function countWords(text: string) {
  const t = text.trim();
  return t ? t.split(/\s+/u).length : 0;
}

/** 1 → "1", 0.25 → "0.25", 0.5 → "0.5". */
export function fmtNum(n: number) {
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100);
}
