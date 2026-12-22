/*
 * A small JSON parser that remembers the line of every value, so import errors can say
 * "line 42: answer must be A–D" instead of "questions[3].answer". Strict JSON (no comments,
 * no trailing commas), same as JSON.parse.
 */

export class JsonSyntaxError extends Error {
  constructor(
    message: string,
    public line: number,
    public column: number,
  ) {
    super(message);
  }
}

export type LocatedJson = {
  value: unknown;
  /** JSON pointer ("/questions/3/answer") → 1-based line number. */
  lines: Map<string, number>;
};

export function parseJsonWithLines(text: string): LocatedJson {
  const src = text.replace(/^﻿/, "");
  const lineStarts = [0];
  for (let i = 0; i < src.length; i++) if (src.charCodeAt(i) === 10) lineStarts.push(i + 1);
  const lineOf = (pos: number) => {
    let lo = 0;
    let hi = lineStarts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (lineStarts[mid] <= pos) lo = mid;
      else hi = mid - 1;
    }
    return lo + 1;
  };
  const fail = (msg: string, pos: number): never => {
    const line = lineOf(pos);
    throw new JsonSyntaxError(`${msg} (line ${line})`, line, pos - lineStarts[line - 1] + 1);
  };

  const lines = new Map<string, number>();
  let i = 0;
  const ws = () => {
    while (i < src.length) {
      const c = src.charCodeAt(i);
      if (c === 32 || c === 9 || c === 10 || c === 13) i++;
      else break;
    }
  };
  const esc = (k: string) => k.replace(/~/g, "~0").replace(/\//g, "~1");

  function parseString(): string {
    const start = i;
    i++; // opening quote
    while (i < src.length) {
      const c = src[i];
      if (c === "\\") i += 2;
      else if (c === '"') break;
      else if (c === "\n") fail("Unterminated string", start);
      else i++;
    }
    if (i >= src.length) fail("Unterminated string", start);
    i++; // closing quote
    try {
      return JSON.parse(src.slice(start, i)) as string;
    } catch {
      return fail("Invalid escape in string", start);
    }
  }

  function parseValue(ptr: string): unknown {
    ws();
    lines.set(ptr, lineOf(i));
    const c = src[i];
    if (c === "{") {
      i++;
      const obj: Record<string, unknown> = {};
      ws();
      if (src[i] === "}") {
        i++;
        return obj;
      }
      for (;;) {
        ws();
        if (src[i] !== '"') fail(src[i] === "}" ? "Trailing comma before }" : "Expected a \"key\"", i);
        const keyPos = i;
        const key = parseString();
        ws();
        if (src[i] !== ":") fail(`Expected ":" after "${key}"`, i);
        i++;
        const childPtr = `${ptr}/${esc(key)}`;
        obj[key] = parseValue(childPtr);
        // Point errors about a member at its key, which is where people look.
        lines.set(childPtr, lineOf(keyPos));
        ws();
        if (src[i] === ",") {
          i++;
          continue;
        }
        if (src[i] === "}") {
          i++;
          return obj;
        }
        fail('Expected "," or "}"', i);
      }
    }
    if (c === "[") {
      i++;
      const arr: unknown[] = [];
      ws();
      if (src[i] === "]") {
        i++;
        return arr;
      }
      for (let n = 0; ; n++) {
        arr.push(parseValue(`${ptr}/${n}`));
        ws();
        if (src[i] === ",") {
          i++;
          ws();
          if (src[i] === "]") fail("Trailing comma before ]", i);
          continue;
        }
        if (src[i] === "]") {
          i++;
          return arr;
        }
        fail('Expected "," or "]"', i);
      }
    }
    if (c === '"') return parseString();
    const m = /^(?:-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null)/.exec(src.slice(i, i + 64));
    if (!m) return fail(i >= src.length ? "Unexpected end of file" : `Unexpected "${src[i]}"`, i);
    i += m[0].length;
    if (m[0] === "true") return true;
    if (m[0] === "false") return false;
    if (m[0] === "null") return null;
    return Number(m[0]);
  }

  const value = parseValue("");
  ws();
  if (i < src.length) fail("Unexpected text after the end of the JSON", i);
  return { value, lines };
}

/** The line for a Zod issue path, falling back to the nearest parent that exists. */
export function lineForPath(lines: Map<string, number>, path: PropertyKey[]): number | null {
  const parts = path.map((p) => String(p).replace(/~/g, "~0").replace(/\//g, "~1"));
  for (let n = parts.length; n >= 0; n--) {
    const ptr = n === 0 ? "" : `/${parts.slice(0, n).join("/")}`;
    const line = lines.get(ptr);
    if (line !== undefined) return line;
  }
  return null;
}
