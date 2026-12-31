export const articleHref = (id: string) => `/constitution/article-${id.toLowerCase()}`;
/** "article-21a" → "21A". Also reads "21A" and "Article-21A", which the page redirects. Null for anything else. */
export const articleFromSlug = (slug: string) => slug.match(/^(?:article-?)?(\d{1,3}[a-z]{0,2})$/i)?.[1].toUpperCase() ?? null;
export const scheduleHref = (n: number) => `/constitution/schedules#schedule-${n}`;
export const amendmentHref = (n: number) => `/constitution/amendments#amendment-${n}`;
export const ordinal = (n: number) => {
  const tens = n % 100;
  return `${n}${tens >= 11 && tens <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" }[n % 10] ?? "th")}`;
};
