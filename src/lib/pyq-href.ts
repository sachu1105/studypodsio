/*
 * A previous-year paper's public address: /pyq/2022-objective. Readable and keyword-bearing, unlike the id.
 * One exam holds at most one paper per year and type (pyq_papers_exam_year_type_unique), so year and type
 * name it. Safe to import from client components: no database here (the lookup is resolvePaperParam in
 * lib/pyq).
 */

export type PaperRef = { year: number; type: "objective" | "descriptive" };

export const paperSlug = (p: PaperRef) => `${p.year}-${p.type}`;

export const paperHref = (p: PaperRef) => `/pyq/${paperSlug(p)}`;

/** Where a question sits on its paper's page: /pyq/2022-objective#q-42. */
export const questionAnchor = (no: number) => `q-${no}`;

export function parsePaperSlug(slug: string): PaperRef | null {
  const m = /^(\d{4})-(objective|descriptive)$/.exec(slug);
  return m ? { year: Number(m[1]), type: m[2] as PaperRef["type"] } : null;
}
