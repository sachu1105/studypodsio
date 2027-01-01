import type { IndexEntry } from "./types";

export const clean = (s: string) =>
  s
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const FILLER = new Set(["article", "articles", "art", "the", "of", "to", "in", "on", "a", "an", "and", "for", "is", "what", "which", "about", "constitution", "indian", "india"]);

const ARTICLE = /^(?:articles?|art)?\s*(\d{1,3})\s*([a-z]{0,2})$/;
const ORDINALS = ["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth", "eleventh", "twelfth"];

type Prepared = { entry: IndexEntry; title: string; keys: string[]; keyText: string; gist: string };
const prepared = new WeakMap<IndexEntry[], Prepared[]>();

function prepare(index: IndexEntry[]) {
  let list = prepared.get(index);
  if (!list) {
    list = index.map((entry) => ({
      entry,
      title: clean(entry.title),
      keys: entry.keys.split(",").map(clean),
      keyText: clean(entry.keys),
      gist: clean(entry.gist),
    }));
    prepared.set(index, list);
  }
  return list;
}

/** Whether two words are at most `max` typing slips apart (a letter added, missing, wrong, or two swapped). */
export function near(a: string, b: string, max: number) {
  if (Math.abs(a.length - b.length) > max) return false;
  let before: number[] = [];
  let row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) next[j] = Math.min(next[j], before[j - 2] + 1);
    }
    before = row;
    row = next;
  }
  return row[b.length] <= max;
}

/** "governer" → "governor". Null when nothing needed fixing or nothing comes close. */
function fixSpelling(list: Prepared[], words: string[]) {
  const vocabulary = new Set(list.flatMap((p) => `${p.title} ${p.keyText} ${p.gist}`.split(" ")));
  const known = [...vocabulary];
  const fixed = words.map((w) => {
    if (w.length < 4 || known.some((k) => k.startsWith(w))) return w;
    return known.find((k) => near(w, k, 1)) ?? (w.length > 6 ? known.find((k) => near(w, k, 2)) : undefined) ?? w;
  });
  return fixed.some((w, i) => w !== words[i]) ? fixed : null;
}

const hasWord = (text: string, word: string) => ` ${text}`.includes(` ${word}`);

/**
 * Best matches first. Understands "21a", "article 21", "19(1)(a)", "42nd amendment" and "7th schedule";
 * anything else is matched on titles, everyday words and explanations.
 */
export function searchConstitution(index: IndexEntry[], query: string, limit = 12): IndexEntry[] {
  // Clause references ("19(1)(a)") point at their Article.
  const q = clean(query.replace(/(\d+\s*[a-z]{0,2})\s*\(.*$/i, "$1"));
  if (!q) return [];

  const amendment = q.match(/^(?:amendment\s*(\d{1,3})|(\d{1,3})\s*(?:st|nd|rd|th)?\s*(?:constitutional\s*)?(?:amendment|amend|amendm\w*))(?:\s*act)?$/);
  if (amendment) {
    const hit = index.filter((e) => e.kind === "amendment" && e.id === (amendment[1] ?? amendment[2]));
    if (hit.length) return hit;
  }
  const schedule = q.match(/^(?:schedule\s*(\d{1,2})|(\d{1,2})\s*(?:st|nd|rd|th)?\s*schedule|(\w+)\s*schedule)$/);
  if (schedule) {
    const id = schedule[1] ?? schedule[2] ?? String(ORDINALS.indexOf(schedule[3]) + 1);
    const hit = index.filter((e) => e.kind === "schedule" && e.id === id);
    if (hit.length) return hit;
  }

  const byNumber = q.match(ARTICLE);
  if (byNumber) {
    const id = byNumber[1] + byNumber[2].toUpperCase();
    const articles = index.filter((e) => e.kind === "article");
    const exact = articles.filter((e) => e.id === id);
    const twin = exact[0]?.twin ? articles.filter((e) => e.id === exact[0].twin) : [];
    // 243 → 243A…; 2 → 2A, then 20, 21…
    const lettered = articles.filter((e) => e.id !== id && e.id.startsWith(id) && /^[A-Z]*$/.test(e.id.slice(id.length)));
    const longer = articles.filter((e) => e.id !== id && e.id.startsWith(id) && !lettered.includes(e));
    const found = [...new Set([...exact, ...twin, ...lettered, ...longer])];
    if (found.length) return found.slice(0, limit);
  }

  const words = q.split(" ").filter((w) => !FILLER.has(w));
  if (!words.length) return [];
  const list = prepare(index);
  let found = byWords(list, words, q);
  if (!found.length) {
    const fixed = fixSpelling(list, words);
    if (fixed) found = byWords(list, fixed, fixed.join(" "));
  }
  return found.slice(0, limit);
}

function byWords(list: Prepared[], words: string[], q: string): IndexEntry[] {
  const phrase = words.join(" ");
  const scored: { entry: IndexEntry; score: number }[] = [];
  for (const p of list) {
    let score = 0;
    let missing = 0;
    for (const w of words) {
      if (hasWord(p.title, w)) score += 8;
      else if (hasWord(p.keyText, w)) score += 7;
      else if (hasWord(p.gist, w)) score += 3;
      else missing++;
    }
    if (missing) continue;
    if (p.keys.includes(q) || p.keys.includes(phrase)) score += 25;
    else if (p.keys.some((k) => k.startsWith(phrase))) score += 10;
    if (p.title === q || p.title === phrase) score += 25;
    else if (hasWord(p.title, phrase)) score += 8;
    if (p.entry.fav) score += 6;
    if (p.entry.omitted) score -= 10;
    if (p.entry.kind === "amendment") score -= 4;
    scored.push({ entry: p.entry, score });
  }
  return scored
    .sort((a, b) => b.score - a.score)
    .map((s) => s.entry);
}
