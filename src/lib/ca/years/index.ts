import type { YearEdition } from "./types";

/** Helpers for the year-end edition. Safe to import from client components; reads are in ./queries.ts. */

export const yearHref = (year: number) => `/current-affairs/year/${year}`;
export const storyCount = (e: Pick<YearEdition, "topics">) => e.topics.reduce((n, t) => n + t.stories.length, 0);

const MONTH = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*/i;
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** 1–12 from "18 July", "1–10 April" or "November"; null when no month is named. */
export function monthOf(when: string): number | null {
  const m = MONTH.exec(when);
  return m ? MONTHS.indexOf(m[1].toLowerCase()) + 1 : null;
}

/** Date order within the year. Stories with only a month go after the dated ones of that month. */
export function byDate(a: { month: number; when: string }, b: { month: number; when: string }) {
  const day = (when: string) => parseInt(when, 10) || 32;
  return a.month - b.month || day(a.when) - day(b.when);
}

export type { YearEdition, YearStory, YearTopic } from "./types";
