import { clean, near } from "@/lib/constitution/search";
import { KINDS, type Entry } from "./types";

/** "agni5" and "K4" are typed as one word, but the names have a space or hyphen there. */
const tidy = (s: string) => clean(s.replace(/([a-z])(\d)/gi, "$1 $2"));
const FILLER = new Set(["the", "of", "to", "in", "on", "a", "an", "and", "for", "is", "what", "which", "missile", "missiles", "mission", "missions", "india", "indian", "indias"]);

type Prepared = { entry: Entry; name: string; main: string; all: string };
const prepared = new WeakMap<Entry[], Prepared[]>();

function prepare(entries: Entry[]) {
  let list = prepared.get(entries);
  if (!list) {
    list = entries.map((entry) => {
      const name = tidy(entry.name);
      // " | " keeps a phrase from matching across two fields.
      const main = [name, tidy(entry.date), String(entry.year ?? ""), tidy(KINDS[entry.kind]), ...entry.keys.split(",").map(tidy)].join(" | ");
      return { entry, name, main, all: [main, tidy(entry.purpose), tidy(entry.vehicle), tidy(entry.result)].join(" | ") };
    });
    prepared.set(entries, list);
  }
  return list;
}

const starts = (text: string, word: string) => ` ${text}`.includes(` ${word}`);

/** By name, year, type ("surface to air") or what it did. An exact phrase beats loose words. */
export function searchEntries(entries: Entry[], query: string): Entry[] {
  const q = tidy(query);
  if (!q) return [];
  const list = prepare(entries);
  const found = match(list, q);
  if (found.length) return found;
  // "chandrayan 3" → "chandrayaan 3"
  const known = [...new Set(list.flatMap((p) => p.main.split(" ")))];
  const fixed = q.split(" ").map((w) => (w.length < 4 ? w : (known.find((k) => near(w, k, 1)) ?? (w.length > 6 ? known.find((k) => near(w, k, 2)) : undefined) ?? w))).join(" ");
  return fixed === q ? [] : match(list, fixed);
}

function match(list: Prepared[], q: string): Entry[] {
  const named = list.filter((p) => starts(p.name, q));
  const exact = list.filter((p) => !named.includes(p) && starts(p.main, q));
  if (named.length || exact.length) return [...named, ...exact].map((p) => p.entry);
  const words = q.split(" ").filter((w) => !FILLER.has(w));
  return words.length ? list.filter((p) => words.every((w) => starts(p.all, w))).map((p) => p.entry) : [];
}
