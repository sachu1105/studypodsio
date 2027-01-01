export type KeyDate = { label: string; value: string; pending: boolean };

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

const PENDING = /^(to be announced|tba|tbd|not announced|awaited|soon)\.?$/i;

/**
 * The key dates field has two parts, split by a line that is just "---": the lines above it are the short
 * timeline on the home and exam pages; the lines below are extra notification details (fee, pay, vacancies…)
 * shown, together with the short list, in the "Full notification details" dialog. No "---" means no details.
 */
export function splitKeyDates(md: string): { summary: string; details: string } {
  const lines = md.replace(/\r\n/g, "\n").split("\n");
  const at = lines.findIndex((l) => /^\s*-{3,}\s*$/.test(l));
  if (at === -1) return { summary: md, details: "" };
  return { summary: lines.slice(0, at).join("\n").trim(), details: lines.slice(at + 1).join("\n").trim() };
}

/**
 * Admins write key dates as a Markdown list: "- **Label:** value". When every line has that shape we draw
 * a timeline; anything else falls back to plain Markdown so free-form notes still render.
 */
export function parseKeyDates(md: string): KeyDate[] | null {
  const lines = md
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return null;
  const items: KeyDate[] = [];
  for (const line of lines) {
    const m = line.match(/^[-*+]\s+\*\*(.+?)\*\*\s*(.*)$/);
    if (!m) return null;
    const label = m[1].replace(/:\s*$/, "").trim();
    const value = m[2].replace(/^[:\-–]\s*/, "").trim();
    if (!label) return null;
    items.push({ label, value: value || "To be announced", pending: !value || PENDING.test(value) });
  }
  return items;
}

export type LastDate = { iso: string; day: string; year: string; extended: boolean };

/**
 * The last date to apply, from the key date whose label says "last date" (value like "4 Jan 2027 (extended)").
 * Null when there is none or it isn't a full date.
 */
export function lastDateToApply(full: string): LastDate | null {
  const item = parseKeyDates(splitKeyDates(full).summary)?.find((i) => /last date/i.test(i.label) && !i.pending);
  const m = item?.value.match(/(\d{1,2})\s+([a-z]{3,9})\.?,?\s+(\d{4})/i);
  if (!item || !m) return null;
  const month = MONTHS.findIndex((name) => name.toLowerCase().startsWith(m[2].slice(0, 3).toLowerCase()));
  if (month === -1) return null;
  const iso = `${m[3]}-${String(month + 1).padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return { iso, day: `${Number(m[1])} ${MONTHS[month]}`, year: m[3], extended: /extend/i.test(item.value) };
}

/** The same, but null once it has passed. `today` is YYYY-MM-DD in India. */
export function openLastDate(full: string, today: string): LastDate | null {
  const last = lastDateToApply(full);
  return last && last.iso >= today ? last : null;
}

/** Back to the stored text: one "- **Label:** value" per line, with "---" before the lines kept for the details. */
export function writeKeyDates(summary: Pick<KeyDate, "label" | "value">[], details: Pick<KeyDate, "label" | "value">[]) {
  const lines = (rows: typeof summary) =>
    rows
      .map((r) => ({ label: r.label.replace(/\*/g, "").replace(/:\s*$/, "").trim(), value: r.value.trim() }))
      .filter((r) => r.label || r.value)
      .map((r) => `- **${r.label}:** ${r.value || "Awaited"}`);
  const [top, more] = [lines(summary), lines(details)];
  return [...top, ...(more.length ? ["---", ...more] : [])].join("\n");
}
