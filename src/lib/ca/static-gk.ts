/** A piece of a line: plain text, or a key fact (bold in the source), which the self-test can hide. */
export type GkPart = { text: string; key: boolean };

const MARKER = /\*\*\s*Static GK\s*:?\s*\*\*\s*:?\s*/i;

/** Stories end with a "**Static GK:** …" line. Its text as parts, or null when the story has none. */
export function staticGk(summaryMd: string): GkPart[] | null {
  const at = MARKER.exec(summaryMd);
  if (!at) return null;
  const line = summaryMd
    .slice(at.index + at[0].length)
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
  if (!line) return null;
  return line
    .split(/\*\*(.+?)\*\*/)
    .map((text, i) => ({ text, key: i % 2 === 1 }))
    .filter((p) => p.text);
}
