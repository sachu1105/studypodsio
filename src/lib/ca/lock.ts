import type { Lock } from "@/lib/paid";
import type { CaEdition, CaPublicItem } from "@/lib/ca/queries";
import type { YearEdition } from "@/lib/ca/years";

/*
 * What a reader without the bundle gets: every headline, and a few whole stories as a sample. The rest is removed on
 * the server, so it never reaches the browser.
 */

/** Whole stories open in each daily edition. Only there: filtered and weekly views would each open different ones. */
export const FREE_STORIES = 2;

const unlockHref = (lock: Lock) => `/bundles/${lock.id}`;

export const lockStories = (items: CaPublicItem[], lock: Lock | null, free = 0): CaPublicItem[] =>
  lock ? items.map((item, i) => (i < free ? item : { ...item, summaryMd: "", sourceUrl: null, unlock: unlockHref(lock) })) : items;

export const lockEdition = <T extends CaEdition>(edition: T, lock: Lock | null, free = 0): T => ({
  ...edition,
  items: lockStories(edition.items, lock, free),
});

/** The first story of each topic stays open. */
export const lockYear = (edition: YearEdition, lock: Lock): YearEdition => ({
  ...edition,
  mixUps: [],
  topics: edition.topics.map((t) => ({
    ...t,
    stories: t.stories.map((s, i) =>
      i === 0 ? s : { ...s, text: "", answer: "", caution: undefined, source: { name: "", url: "" }, unlock: unlockHref(lock) },
    ),
  })),
});
