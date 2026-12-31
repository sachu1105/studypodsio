import "server-only";

import { unstable_cache } from "next/cache";
import data from "@/lib/constitution/data.json";
import { getDb, isDbConfigured, schema as s } from "@/db";
import { CONTENT_TAG } from "@/lib/content";
import { pgCode } from "@/lib/db-errors";
import { AMENDMENT_GISTS, SCHEDULES } from "./extras";
import { amendmentHref, articleHref, ordinal, scheduleHref } from "./href";
import { tipFor, twinOf } from "./memory";
import type { Article, Change, IndexEntry } from "./types";

/*
 * The text is the Government of India's own edition (Legislative Department), read by scripts/constitution.
 * Explanations are ours. Anything saved in Admin → Constitution replaces the built-in version of that field.
 */

export const TEXT_AS_OF = data.asOf;
export const PARTS = data.parts;
export const SOURCE_URL = "https://legislative.gov.in/constitution-of-india/";

export type ArticleEdit = { gist: string; keys: string; tip: string; note: string; bodyText: string };

/** Everything the admin has changed, by Article. */
export async function readArticleEdits(): Promise<Record<string, ArticleEdit>> {
  if (!isDbConfigured) return {};
  try {
    const rows = await getDb().select().from(s.constitutionEdits);
    return Object.fromEntries(rows.map((r) => [r.articleId, { gist: r.gist, keys: r.keys, tip: r.tip, note: r.note, bodyText: r.bodyText }]));
  } catch (err) {
    // Deployed before its migration ran (undefined_table): the built-in version still shows.
    if (pgCode(err) === "42P01") return {};
    throw err;
  }
}
const cachedEdits = unstable_cache(readArticleEdits, ["constitution-edits"], { tags: [CONTENT_TAG], revalidate: 3600 });

/** With the admin's changes. `textUpdated`: the official text was replaced by hand after our edition. */
export type FullArticle = Article & { tip?: string; textUpdated: boolean };

function withEdit(a: Article, e?: ArticleEdit): FullArticle {
  return {
    ...a,
    gist: e?.gist || a.gist,
    keys: e?.keys ? `${e.keys}, ${a.keys}` : a.keys,
    note: e?.note || a.note,
    tip: e?.tip || tipFor(a.id),
    body: e?.bodyText ? e.bodyText.split("\n").filter((l) => l.trim()).map((l) => [Math.min(2, Math.floor((l.length - l.trimStart().length) / 2)), l.trim()]) : a.body,
    textUpdated: Boolean(e?.bodyText),
  };
}

/** The built-in version, for the admin form's placeholders. */
export const builtInArticle = (id: string) => data.articles.find((a) => a.id === id);

export async function getArticles(): Promise<FullArticle[]> {
  const edits = await cachedEdits();
  return data.articles.map((a) => withEdit(a, edits[a.id]));
}

/** Changed after the edition our text comes from, so the wording shown may be out of date. */
export const changesAfterText = (a: Article) => a.am.filter((c) => c.wef && c.wef > TEXT_AS_OF);

/** Every numbered amendment we know about, newest first, with the Articles it changed. */
export function getAmendments() {
  const map = new Map<number, { n: number; year: number; gist?: string; articles: string[] }>();
  for (const [n, g] of Object.entries(AMENDMENT_GISTS)) map.set(Number(n), { n: Number(n), year: g.y, gist: g.d, articles: [] });
  for (const a of data.articles) {
    for (const c of a.am) {
      if (!c.n) continue;
      const row = map.get(c.n) ?? { n: c.n, year: c.y, articles: [] };
      if (!row.articles.includes(a.id)) row.articles.push(a.id);
      map.set(c.n, row);
    }
  }
  return [...map.values()].sort((a, b) => b.n - a.n);
}

export const changeName = (c: Change) => (c.n ? `${ordinal(c.n)} Amendment, ${c.y}` : /Order/.test(c.act ?? "") ? `${c.act}, ${c.y}` : `${c.act}, ${c.y}`);

export async function getSearchIndex(): Promise<IndexEntry[]> {
  const articles = await getArticles();
  return [
    {
      kind: "preamble",
      id: "Preamble",
      title: "Preamble",
      gist: "We, the people of India: the opening promise of justice, liberty, equality and fraternity.",
      keys: "preamble, we the people, socialist, secular, sovereign, democratic, republic, justice liberty equality fraternity",
      href: "/constitution/preamble",
    },
    ...articles.map((a): IndexEntry => {
      const last = a.am.at(-1);
      return {
        kind: "article",
        id: a.id,
        title: a.title,
        gist: a.gist,
        keys: a.keys,
        href: articleHref(a.id),
        part: a.part,
        ...(a.fav && { fav: true }),
        ...(a.omitted && { omitted: true }),
        ...(last && { last: `${changeName(last)}: ${last.d}`, changes: a.am.length }),
        ...(twinOf(a.id) && { twin: twinOf(a.id)!.id }),
        ...(a.tip && { tip: a.tip }),
      };
    }),
    ...SCHEDULES.map((x): IndexEntry => ({
      kind: "schedule",
      id: String(x.n),
      title: x.title,
      gist: x.gist,
      keys: `${x.name}, ${x.keys}`,
      href: scheduleHref(x.n),
      ...(x.trick && { tip: x.trick }),
    })),
    ...getAmendments().map((m): IndexEntry => ({
      kind: "amendment",
      id: String(m.n),
      title: `${ordinal(m.n)} Amendment, ${m.year}`,
      gist: m.gist ?? `Changed ${m.articles.length === 1 ? "Article" : "Articles"} ${m.articles.slice(0, 8).join(", ")}${m.articles.length > 8 ? " and more" : ""}.`,
      keys: "",
      href: amendmentHref(m.n),
    })),
  ];
}

export const allArticleNames = data.articles.map((a) => ({ id: a.id, title: a.title }));
