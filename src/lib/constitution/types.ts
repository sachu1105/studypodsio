/** One change to an Article. `n` is the amendment number; null for other Acts and Orders, named in `act`. */
export type Change = { n: number | null; y: number; d: string; act?: string; wef?: string; when?: string; struck?: boolean };

export type Article = {
  /** As printed: "21A". */
  id: string;
  title: string;
  part: string;
  chapter: string;
  group: string;
  /** Our own one or two line explanation. */
  gist: string;
  /** Everyday words people search for, comma separated. */
  keys: string;
  /** [indent level, text]. Empty for removed Articles. */
  body: [number, string][];
  am: Change[];
  /** Asked often: used by the number drill. */
  fav?: boolean;
  omitted?: boolean;
  /** Something the printed text doesn't tell you, e.g. a judgment. */
  note?: string;
};

export type ConstitutionData = { asOf: string; parts: Record<string, string>; articles: Article[] };

/** What the search box downloads: no Article text. */
export type IndexEntry = {
  kind: "article" | "schedule" | "amendment" | "preamble";
  /** "21A", "7", "42" */
  id: string;
  title: string;
  gist: string;
  keys: string;
  href: string;
  part?: string;
  fav?: boolean;
  omitted?: boolean;
  /** Most recent change, in one line. */
  last?: string;
  changes?: number;
  twin?: string;
  tip?: string;
};
