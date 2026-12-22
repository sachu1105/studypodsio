/** Fixed buckets for "% of the paper", so colours mean the same thing under any filter. */
export const HEAT_STEPS = [
  { min: 0, max: 0, label: "Not asked" },
  { min: 0, max: 3, label: "up to 3%" },
  { min: 3, max: 6, label: "3–6%" },
  { min: 6, max: 10, label: "6–10%" },
  { min: 10, max: 15, label: "10–15%" },
  { min: 15, max: Infinity, label: "over 15%" },
] as const;

export function heatStep(pct: number) {
  if (pct <= 0) return 0;
  if (pct <= 3) return 1;
  if (pct <= 6) return 2;
  if (pct <= 10) return 3;
  if (pct <= 15) return 4;
  return 5;
}
export const heatClass = (pct: number) => (pct > 0 ? `heat-${heatStep(pct)}` : "");
