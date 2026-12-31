/*
 * What can go in a bundle besides previous papers (those link to their bundle themselves). To sell another part of the
 * site: add its kind here, list it in sellableItems (src/lib/admin/queries.ts) and lock its pages with getLock.
 */

export const ITEM_KINDS = ["current_affairs", "ca_year"] as const;
export type ItemKind = (typeof ITEM_KINDS)[number];
/** `ref` says which one, e.g. the year. Empty when there is only one of its kind. */
export type BundleItem = { kind: ItemKind; ref: string };

export function describeItem({ kind, ref }: BundleItem) {
  return kind === "current_affairs"
    ? {
        title: "Daily and weekly current affairs",
        text: "Every daily edition, the weekly digests and Quick revise, with new stories as they are published.",
        href: "/current-affairs",
      }
    : {
        title: `Current affairs ${ref}, year-end edition`,
        text: `The stories of ${ref} by month and topic, each with a likely question, and a self-test.`,
        href: `/current-affairs/year/${ref}`,
      };
}

/** The admin form's checkbox values: "paper:<id>", "current_affairs:", "ca_year:2026". */
export const itemKey = (kind: ItemKind | "paper", ref: string) => `${kind}:${ref}`;

/** Splits the ticked boxes into papers and other items; null when one isn't something we sell. */
export function parseItemKeys(keys: string[]): { paperIds: string[]; items: BundleItem[] } | null {
  const paperIds: string[] = [];
  const items: BundleItem[] = [];
  for (const key of new Set(keys)) {
    if (/^paper:[0-9a-f-]{36}$/i.test(key)) paperIds.push(key.slice("paper:".length));
    else if (key === "current_affairs:") items.push({ kind: "current_affairs", ref: "" });
    else if (/^ca_year:\d{4}$/.test(key)) items.push({ kind: "ca_year", ref: key.slice("ca_year:".length) });
    else return null;
  }
  return { paperIds, items };
}
