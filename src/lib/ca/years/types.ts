/** The year-end edition of current affairs: one row per year in ca_year_editions, uploaded in Admin as JSON (./format.ts). */

export type YearStory = {
  /** Used in the link to the story (#vikram-1). Keep it stable once published. */
  id: string;
  /** 1–12: where the story sits on the year dial. */
  month: number;
  /** The date as shown: "18 July", or "November" when only the month is certain. */
  when: string;
  title: string;
  text: string;
  /** The question an exam could ask, and its answer. "Test yourself" hides everything but the question. */
  ask: string;
  answer: string;
  source: { name: string; url: string };
  /** What is uncertain or disputed. Shown under the story. */
  caution?: string;
  /** Makes it one of the year's big stories: a large panel, listed next to the dial. */
  figure?: { value: string; label: string };
  /** Never stored: where to buy the edition, for a reader who hasn't. The text was left out (src/lib/ca/lock.ts). */
  unlock?: string;
};

export type YearTopic = {
  id: string;
  title: string;
  /** Its colour on the dial: one of the --year-N variables in globals.css. */
  tone: 1 | 2 | 3 | 4 | 5 | 6;
  stories: YearStory[];
};

/** What the database keeps for a year. */
export type YearContent = {
  intro: string;
  topics: YearTopic[];
  /** Pairs that are easy to swap in an exam. */
  mixUps: { title: string; pairs: [name: string, meaning: string][] }[];
};

export type YearEdition = YearContent & {
  year: number;
  /** ISO times. */
  published: string;
  updated: string;
};
