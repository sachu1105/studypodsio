import { Fragment, type ReactNode } from "react";

/*
 * Tiny, safe inline Markdown for question text and options: **bold**, *italic* / _italic_, `code`,
 * and line breaks. Builds React nodes (never HTML strings), so nothing can be injected. No dependencies,
 * so it is cheap to use in client components such as the test runner. Malayalam passes through as-is.
 */

const TOKEN = /(\*\*[^*\n]+\*\*|__[^_\n]+__|`[^`\n]+`|\*[^*\n]+\*|_[^_\s][^_\n]*_)/g;

function renderLine(line: string, key: string): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  let i = 0;
  for (const m of line.matchAll(TOKEN)) {
    const start = m.index ?? 0;
    if (start > last) out.push(line.slice(last, start));
    const t = m[0];
    const k = `${key}-${i++}`;
    if (t.startsWith("**") || t.startsWith("__")) out.push(<strong key={k} className="font-semibold">{t.slice(2, -2)}</strong>);
    else if (t.startsWith("`")) out.push(<code key={k} className="rounded bg-muted px-1 font-mono text-[0.9em]">{t.slice(1, -1)}</code>);
    else out.push(<em key={k}>{t.slice(1, -1)}</em>);
    last = start + t.length;
  }
  if (last < line.length) out.push(line.slice(last));
  return out;
}

export function InlineMd({ text, className }: { text: string; className?: string }) {
  const lines = text.split("\n");
  return (
    <span className={className}>
      {lines.map((line, i) => (
        <Fragment key={i}>
          {i > 0 && <br />}
          {renderLine(line, String(i))}
        </Fragment>
      ))}
    </span>
  );
}
