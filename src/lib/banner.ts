import { isIsoDate } from "@/lib/ca/constants";
import { lastDateToApply, type LastDate } from "@/lib/key-dates";
import { hrefSchema } from "@/lib/topic-links";

/*
 * The line above the header, set in Admin → Settings: a countdown to the last date in the key dates, or the admin's
 * own message. Either can open a page; a message can have a last day.
 */
export type BannerMode = "countdown" | "message";
export type BannerOptions = { mode?: BannerMode; href: string; until: string };
export type Banner = { kind: "countdown"; iso: string; day: string; href: string } | { kind: "message"; text: string; href: string; until: string };

/** Where the countdown goes when the admin picks no page. */
export const EXAM_PAGE = "/kerala-high-court-assistant";

const DAY_MS = 86_400_000;

export function readBannerOptions(value: unknown): BannerOptions {
  const saved = (value ?? {}) as Record<string, unknown>;
  return {
    mode: saved.mode === "countdown" || saved.mode === "message" ? saved.mode : undefined,
    href: hrefSchema.safeParse(saved.href).data ?? "",
    until: isIsoDate(saved.until) ? saved.until : "",
  };
}

/** Announcements saved before the admin could choose: a countdown when empty or about the last date to apply. */
export function bannerMode(options: BannerOptions, text: string, last: LastDate | null): BannerMode {
  if (options.mode) return options.mode;
  return last && (!text.trim() || mentions(text, last.day)) ? "countdown" : "message";
}

export function makeBanner(mode: BannerMode, { text, href, until, last }: { text: string; href: string; until: string; last: LastDate | null }): Banner | null {
  if (mode === "countdown") return last && { kind: "countdown", iso: last.iso, day: last.day, href: href || EXAM_PAGE };
  return text.trim() ? { kind: "message", text: text.trim(), href, until } : null;
}

export function currentBanner(settings: { announcement: string; announcementActive: boolean; keyDatesMd: string }, options: BannerOptions): Banner | null {
  if (!settings.announcementActive) return null;
  const last = lastDateToApply(settings.keyDatesMd);
  return makeBanner(bannerMode(options, settings.announcement, last), { text: settings.announcement, href: options.href, until: options.until, last });
}

/** The words for `today` (YYYY-MM-DD in India), or null once its last day has passed. */
export function bannerWords(banner: Banner, today: string): { strong?: string; text: string } | null {
  if (banner.kind === "message") return banner.until && banner.until < today ? null : { text: banner.text };
  const left = Math.round((Date.parse(banner.iso) - Date.parse(today)) / DAY_MS);
  if (left < 0) return null;
  if (left === 0) return { strong: "Last day to apply", text: "Closes today" };
  return { strong: left === 1 ? "1 day left to apply" : `${left} days left to apply`, text: `Closes ${banner.day}` };
}

/** "4 January" is also found as "4 Jan" and "4th January", but not inside "14 January". */
function mentions(text: string, day: string) {
  const [date, month] = day.split(" ");
  return new RegExp(`\\b${date}(?:st|nd|rd|th)?\\s+${month.slice(0, 3)}`, "i").test(text);
}
