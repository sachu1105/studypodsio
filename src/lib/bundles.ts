import "server-only";

import { and, asc, count, eq, gt } from "drizzle-orm";
import { getDb, schema as s } from "@/db";
import { getPyqPaper, getPyqPapers, type PaperSummary } from "@/lib/pyq";

export type BundlePageData = {
  id: string;
  title: string;
  description: string;
  priceInr: number;
  compareAtInr: number | null;
  examTitle: string;
  /** The published previous year papers this bundle unlocks, newest first. */
  papers: BundlePaper[];
  /** Free papers from the same years (e.g. the descriptive paper), shown as "also free", never as bought. */
  freePapers: PaperSummary[];
};

/** A paper in the bundle, with how its questions split across the syllabus (objective papers). */
export type BundlePaper = PaperSummary & { subjects: { name: string; count: number }[] };

/** An active bundle with its published papers. Public data only. */
export async function getBundlePage(bundleId: string): Promise<BundlePageData | null> {
  const db = getDb();
  const [bundle] = await db
    .select({
      id: s.bundles.id,
      title: s.bundles.title,
      description: s.bundles.description,
      priceInr: s.bundles.priceInr,
      compareAtInr: s.bundles.compareAtInr,
      examTitle: s.exams.name,
    })
    .from(s.bundles)
    .innerJoin(s.exams, eq(s.exams.id, s.bundles.examId))
    .where(and(eq(s.bundles.id, bundleId), eq(s.bundles.isActive, true)))
    .limit(1);
  if (!bundle) return null;

  const all = (await getPyqPapers()).sort((a, b) => b.year - a.year || a.type.localeCompare(b.type));
  const papers = await Promise.all(
    all
      .filter((p) => p.bundle?.id === bundle.id)
      .map(async (p): Promise<BundlePaper> => {
        if (p.type !== "objective") return { ...p, subjects: [] };
        // Cached and answer-free: the same data the public question browser uses.
        const detail = await getPyqPaper(p.id);
        const counts = new Map<string, number>();
        for (const q of detail?.questions ?? []) counts.set(q.subject.name, (counts.get(q.subject.name) ?? 0) + 1);
        return { ...p, subjects: [...counts].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count) };
      }),
  );
  const years = new Set(papers.map((p) => p.year));
  const freePapers = all.filter((p) => p.access === "free" && years.has(p.year));
  return { ...bundle, papers, freePapers };
}

/** Active bundles for the listing page and sitemap, with how many published paid papers each includes. */
export async function getActiveBundles() {
  const db = getDb();
  return db
    .select({
      id: s.bundles.id,
      title: s.bundles.title,
      description: s.bundles.description,
      priceInr: s.bundles.priceInr,
      paperCount: count(s.pyqPapers.id),
    })
    .from(s.bundles)
    .leftJoin(
      s.pyqPapers,
      and(eq(s.pyqPapers.bundleId, s.bundles.id), eq(s.pyqPapers.access, "bundle"), eq(s.pyqPapers.isPublished, true)),
    )
    .where(eq(s.bundles.isActive, true))
    .groupBy(s.bundles.id)
    // A bundle with no paid papers (e.g. all "free for now") has nothing to sell: leave it out.
    .having(gt(count(s.pyqPapers.id), 0))
    .orderBy(asc(s.bundles.priceInr));
}
