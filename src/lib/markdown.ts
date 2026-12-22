export type MarkdownSection = { id: string; title: string; body: string };

/** Plain text of a heading line: strips emphasis, code and link syntax. */
export function plainText(md: string) {
  return md
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/[*_`~]/g, "")
    .trim();
}

export function slugify(text: string) {
  return (
    text
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^\p{L}\p{N}\s-]/gu, "")
      .trim()
      .replace(/\s+/g, "-")
      .slice(0, 60) || "section"
  );
}

/**
 * Splits notes into an intro (before the first "## ") and one section per H2, so each section
 * can render as an accordion item. Headings inside fenced code blocks are ignored.
 */
export function splitSections(md: string): { intro: string; sections: MarkdownSection[] } {
  const lines = md.replace(/\r\n/g, "\n").split("\n");
  const intro: string[] = [];
  const sections: { title: string; lines: string[] }[] = [];
  let inFence = false;

  for (const line of lines) {
    if (/^\s*(```|~~~)/.test(line)) inFence = !inFence;
    const h2 = !inFence && /^##\s+(.+?)\s*#*\s*$/.exec(line);
    if (h2) {
      sections.push({ title: plainText(h2[1]), lines: [] });
    } else if (sections.length) {
      sections[sections.length - 1].lines.push(line);
    } else {
      intro.push(line);
    }
  }

  const used = new Map<string, number>();
  return {
    intro: intro.join("\n").trim(),
    sections: sections.map((sec) => {
      const base = slugify(sec.title);
      const n = used.get(base) ?? 0;
      used.set(base, n + 1);
      return { id: n ? `${base}-${n}` : base, title: sec.title, body: sec.lines.join("\n").trim() };
    }),
  };
}

export function readingMinutes(md: string) {
  const words = md.split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 200));
}
