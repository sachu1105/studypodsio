import "server-only";

import { createHash } from "node:crypto";
import { XMLParser } from "fast-xml-parser";
import { publicEnv } from "@/lib/env";

export type FeedEntry = {
  guid: string;
  title: string;
  link: string | null;
  publishedAt: Date | null;
  /** Plain-text feed description, trimmed. Admin-only. */
  summary: string;
};

const MAX_BYTES = 3 * 1024 * 1024;
const RAW_SUMMARY_MAX = 1200;

/** Honest, identifiable user agent: publishers can see who we are and how to reach us. */
const USER_AGENT = `StudyPodsBot/1.0 (+${publicEnv.NEXT_PUBLIC_SITE_URL})`;

const PRIVATE_HOST =
  /^(localhost|0\.0\.0\.0|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|\[?::1\]?$|\[?f[cd][0-9a-f]{2}:)/i;

/** Feed URLs are entered by admins and fetched server-side: allow only http(s) and, in production, public hosts. */
export function assertFetchableUrl(raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("Not a valid URL.");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error("Only http and https feeds are supported.");
  const allowPrivate = process.env.NODE_ENV !== "production" || process.env.CA_ALLOW_PRIVATE_FEEDS === "1";
  if (!allowPrivate && PRIVATE_HOST.test(url.hostname)) throw new Error("Private network addresses are not allowed.");
  return url;
}

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  textNodeName: "#text",
  trimValues: true,
  processEntities: true,
  htmlEntities: true,
});

const asArray = <T>(v: T | T[] | undefined | null): T[] => (v == null ? [] : Array.isArray(v) ? v : [v]);

function text(v: unknown): string {
  if (v == null) return "";
  if (typeof v === "string" || typeof v === "number") return String(v);
  if (typeof v === "object" && "#text" in (v as Record<string, unknown>)) return String((v as Record<string, unknown>)["#text"]);
  return "";
}

function stripHtml(html: string): string {
  return html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n")
    .trim();
}

function parseDate(v: unknown): Date | null {
  const s = text(v).trim();
  if (!s) return null;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
}

function clip(s: string, max: number) {
  return s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s;
}

function fallbackGuid(title: string, link: string | null, date: Date | null) {
  return `sha1:${createHash("sha1").update(`${title}|${link ?? ""}|${date?.toISOString() ?? ""}`).digest("hex")}`;
}

/** Parses RSS 2.0 or Atom XML into feed entries. */
export function parseFeed(xml: string): FeedEntry[] {
  const doc = parser.parse(xml) as Record<string, unknown>;

  const rss = doc.rss as { channel?: { item?: unknown } } | undefined;
  if (rss?.channel) {
    return asArray(rss.channel.item as Record<string, unknown>[])
      .map((item) => {
        const title = stripHtml(text(item.title));
        const link = text(item.link).trim() || null;
        const publishedAt = parseDate(item.pubDate ?? item["dc:date"]);
        const guid = text(item.guid).trim() || link || fallbackGuid(title, link, publishedAt);
        const summary = clip(stripHtml(text(item.description ?? item["content:encoded"])), RAW_SUMMARY_MAX);
        return { guid, title, link, publishedAt, summary };
      })
      .filter((e) => e.title);
  }

  const feed = doc.feed as { entry?: unknown } | undefined;
  if (feed) {
    return asArray(feed.entry as Record<string, unknown>[])
      .map((entry) => {
        const title = stripHtml(text(entry.title));
        const links = asArray(entry.link as Record<string, string>[]);
        const alt = links.find((l) => !l["@_rel"] || l["@_rel"] === "alternate") ?? links[0];
        const link = alt?.["@_href"] ?? null;
        const publishedAt = parseDate(entry.published ?? entry.updated);
        const guid = text(entry.id).trim() || link || fallbackGuid(title, link, publishedAt);
        const summary = clip(stripHtml(text(entry.summary ?? entry.content)), RAW_SUMMARY_MAX);
        return { guid, title, link, publishedAt, summary };
      })
      .filter((e) => e.title);
  }

  throw new Error("Not an RSS or Atom feed.");
}

export async function fetchFeed(rawUrl: string): Promise<FeedEntry[]> {
  const url = assertFetchableUrl(rawUrl);
  const res = await fetch(url, {
    headers: { "User-Agent": USER_AGENT, Accept: "application/rss+xml, application/atom+xml, application/xml;q=0.9, text/xml;q=0.8" },
    cache: "no-store",
    redirect: "follow",
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`Feed returned HTTP ${res.status}`);
  const length = Number(res.headers.get("content-length") ?? 0);
  if (length > MAX_BYTES) throw new Error("Feed is too large.");
  const xml = await res.text();
  if (xml.length > MAX_BYTES) throw new Error("Feed is too large.");
  return parseFeed(xml);
}
