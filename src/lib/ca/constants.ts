/** Current affairs: labels and IST date helpers. Safe to import from client components. */

export const CA_CATEGORIES = [
  "national",
  "kerala",
  "international",
  "economy",
  "science_tech",
  "awards",
  "sports",
  "appointments",
  "schemes",
  "defence",
  "environment",
  "days_events",
] as const;

export type CaCategoryKey = (typeof CA_CATEGORIES)[number];

export const CA_CATEGORY_LABELS: Record<CaCategoryKey, string> = {
  national: "National",
  kerala: "Kerala",
  international: "International",
  economy: "Economy",
  science_tech: "Science & tech",
  awards: "Awards",
  sports: "Sports",
  appointments: "Appointments",
  schemes: "Schemes",
  defence: "Defence",
  environment: "Environment",
  days_events: "Days & events",
};

export const isCaCategory = (v: unknown): v is CaCategoryKey =>
  typeof v === "string" && (CA_CATEGORIES as readonly string[]).includes(v);

export const CA_TAG = "current-affairs";

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Today's date in India as YYYY-MM-DD. */
export function todayIST(now = new Date()): string {
  return new Date(now.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

/** Adds days to a YYYY-MM-DD date. */
export function addDays(isoDate: string, days: number): string {
  return new Date(Date.parse(`${isoDate}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

/** The Monday of the week containing `isoDate` (weeks run Monday to Sunday). */
export function mondayOf(isoDate: string): string {
  const day = new Date(`${isoDate}T00:00:00Z`).getUTCDay(); // 0 = Sunday
  return addDays(isoDate, -((day + 6) % 7));
}

/** The previous complete Monday–Sunday week, in IST. */
export function previousWeek(now = new Date()): { weekStart: string; weekEnd: string } {
  const weekStart = addDays(mondayOf(todayIST(now)), -7);
  return { weekStart, weekEnd: addDays(weekStart, 6) };
}

export const isIsoDate = (v: unknown): v is string =>
  typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));

const dateFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const shortFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
const weekdayFmt = new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

export const formatCaDate = (isoDate: string) => dateFmt.format(new Date(`${isoDate}T00:00:00Z`));
export const formatCaShort = (isoDate: string) => shortFmt.format(new Date(`${isoDate}T00:00:00Z`));
export const formatCaWeekday = (isoDate: string) => weekdayFmt.format(new Date(`${isoDate}T00:00:00Z`));

/** "7–13 December 2026", or "28 December 2026 – 3 January 2027" across a month/year boundary. */
export function formatWeekRange(weekStart: string, weekEnd: string): string {
  const a = new Date(`${weekStart}T00:00:00Z`);
  const b = new Date(`${weekEnd}T00:00:00Z`);
  if (a.getUTCMonth() === b.getUTCMonth() && a.getUTCFullYear() === b.getUTCFullYear()) {
    return `${a.getUTCDate()}–${dateFmt.format(b)}`;
  }
  return `${dateFmt.format(a)} – ${dateFmt.format(b)}`;
}

// ── Editions: news goes up once a day, Monday to Friday, at 12 noon IST ──────

/** Hour (IST, 24h) the day's edition is published. */
export const CA_EDITION_HOUR = 12;
/** Days with an edition, as getUTCDay() numbers in IST: Monday to Friday. */
export const CA_EDITION_DAYS = [1, 2, 3, 4, 5] as const;
export const CA_EDITION_TIME_LABEL = "12 noon";

const istParts = (now: Date) => {
  const ist = new Date(now.getTime() + IST_OFFSET_MS);
  return { day: ist.getUTCDay(), minutes: ist.getUTCHours() * 60 + ist.getUTCMinutes() };
};
const isEditionDay = (isoDate: string) =>
  (CA_EDITION_DAYS as readonly number[]).includes(new Date(`${isoDate}T00:00:00Z`).getUTCDay());

export type EditionStatus = {
  /** out: today's edition is published. soon: due later today. late: due time passed, not out yet. off: no edition today. */
  kind: "out" | "soon" | "late" | "off";
  /** The date of the next edition still to come (YYYY-MM-DD). */
  next: string;
};

/** Where today stands, given the date of the latest published edition. */
export function editionStatus(latestEdition: string | null, now = new Date()): EditionStatus {
  const today = todayIST(now);
  let next = addDays(today, 1);
  while (!isEditionDay(next)) next = addDays(next, 1);
  if (latestEdition === today) return { kind: "out", next };
  if (!isEditionDay(today)) return { kind: "off", next };
  const due = istParts(now).minutes < CA_EDITION_HOUR * 60;
  return { kind: due ? "soon" : "late", next: today };
}

/**
 * When an uploaded file's stories count as published, which decides their edition. A file dated before
 * today (a late upload) goes to noon IST on its own day; any other file is published now.
 */
export function editionPublishedAt(fileDate: string | undefined, now = new Date()): Date {
  if (!fileDate || fileDate >= todayIST(now)) return now;
  return new Date(Date.parse(`${fileDate}T00:00:00Z`) + CA_EDITION_HOUR * 60 * 60 * 1000 - IST_OFFSET_MS);
}

const timeFmt = new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
/** "12:04 pm" in IST. */
export const formatCaTime = (iso: string) => timeFmt.format(new Date(iso)).replace(/\s?([ap])\.?m\.?/i, " $1m").toLowerCase();
