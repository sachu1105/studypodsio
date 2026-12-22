/* Text helpers shared by the importers, the question editor and duplicate detection (client + server). */

/** Lower-case, strip punctuation/markdown and collapse spaces. Keeps Malayalam letters. */
export function normalizeQuestion(text: string) {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[*_`~"'“”‘’()[\]{}.,;:!?\-–—/\\|]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function bigrams(s: string) {
  const out = new Map<string, number>();
  const t = s.replace(/\s+/g, " ");
  for (let i = 0; i < t.length - 1; i++) {
    const g = t.slice(i, i + 2);
    out.set(g, (out.get(g) ?? 0) + 1);
  }
  return out;
}

/** Sørensen–Dice similarity of two normalised strings, 0…1. */
export function similarity(a: string, b: string) {
  if (a === b) return 1;
  if (a.length < 2 || b.length < 2) return 0;
  const A = bigrams(a);
  const B = bigrams(b);
  let overlap = 0;
  for (const [g, n] of A) overlap += Math.min(n, B.get(g) ?? 0);
  return (2 * overlap) / (a.length - 1 + (b.length - 1));
}

/** "general-knowledge" → "General Knowledge" (for topics created from an unknown slug). */
export function titleFromSlug(slug: string) {
  return slug
    .split("-")
    .filter(Boolean)
    .map((w) => (w.length <= 2 && w !== "gk" ? w : w[0].toUpperCase() + w.slice(1)))
    .join(" ")
    .replace(/\bGk\b/, "GK");
}

/** Accepts "A"–"D" (any case, also "option b") or 0–3 / "0"–"3". Returns a–d or null. */
export function parseAnswer(v: unknown): "a" | "b" | "c" | "d" | null {
  if (typeof v === "number") return Number.isInteger(v) && v >= 0 && v <= 3 ? (["a", "b", "c", "d"] as const)[v] : null;
  if (typeof v !== "string") return null;
  const t = v.trim().toLowerCase().replace(/^option\s*/, "").replace(/[).:]$/, "").replace(/^\(/, "");
  if (["a", "b", "c", "d"].includes(t)) return t as "a" | "b" | "c" | "d";
  if (/^[0-3]$/.test(t)) return (["a", "b", "c", "d"] as const)[Number(t)];
  return null;
}
