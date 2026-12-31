/** Policy text helpers. No server-only import: the admin editor's preview uses them too. */

/**
 * Text between [payments] and [/payments] is kept while the site takes real payments and dropped otherwise.
 * Works around whole paragraphs (each marker on its own line) and inside a sentence.
 */
export function applyPayments(md: string, payments: boolean): string {
  const keep = (_: string, inner: string) => (payments ? inner : "");
  return md
    .replace(/\r\n/g, "\n")
    .replace(/^\[payments\][ \t]*\n([\s\S]*?)^\[\/payments\][ \t]*(?:\n|$)/gm, keep)
    .replace(/\[payments\]([\s\S]*?)\[\/payments\]/g, keep);
}

/** What's wrong with the markers, or null. A lone marker would show on the page, or hide the wrong text. */
export function paymentMarkerError(md: string): string | null {
  let open = false;
  for (const [marker] of md.matchAll(/\[\/?payments\]/g)) {
    if (marker === "[payments]") {
      if (open) return "There are two [payments] in a row. Close the first with [/payments].";
      open = true;
    } else {
      if (!open) return "There is a [/payments] without a [payments] before it.";
      open = false;
    }
  }
  return open ? "A [payments] is never closed. Add [/payments] where that part ends." : null;
}
