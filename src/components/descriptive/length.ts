export type LengthBand = "none" | "short" | "good" | "over" | "far-over";

/** Within the limit (from 80%) is good; up to 10% over is a warning; beyond that is too long. */
export function lengthBand(words: number, limit: number | null): LengthBand {
  if (!limit) return "none";
  const r = words / limit;
  if (r < 0.8) return "short";
  if (r <= 1) return "good";
  if (r <= 1.1) return "over";
  return "far-over";
}
