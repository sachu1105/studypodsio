import "server-only";

import { and, asc, count, desc, eq, isNull, ne } from "drizzle-orm";
import { getDb, schema as s } from "@/db";
import { describeItem, itemKey } from "@/lib/bundle-items";
import { paperHref } from "@/lib/pyq-href";

export async function subjectOptions() {
  const rows = await getDb()
    .select({ id: s.subjects.id, name: s.subjects.name, exam: s.exams.name })
    .from(s.subjects)
    .innerJoin(s.exams, eq(s.exams.id, s.subjects.examId))
    .orderBy(asc(s.exams.name), asc(s.subjects.sortOrder));
  return rows.map((r) => ({ value: r.id, label: `${r.exam} › ${r.name}` }));
}

/** Every topic as "Subject › Topic" or "Subject › Topic › Subtopic", in syllabus order. */
export async function topicOptions() {
  const rows = await getDb()
    .select({ id: s.topics.id, title: s.topics.title, slug: s.topics.slug, parentId: s.topics.parentId, subject: s.subjects.name })
    .from(s.topics)
    .innerJoin(s.subjects, eq(s.subjects.id, s.topics.subjectId))
    .orderBy(asc(s.subjects.sortOrder), asc(s.topics.sortOrder), asc(s.topics.title));
  const ordered = rows.filter((r) => !r.parentId).flatMap((r) => [r, ...rows.filter((c) => c.parentId === r.id)]);
  return ordered.map((r) => {
    const parent = r.parentId ? rows.find((p) => p.id === r.parentId) : null;
    return { value: r.id, label: [r.subject, parent?.title, r.title].filter(Boolean).join(" › "), slug: r.slug };
  });
}

export async function examOptions() {
  const rows = await getDb().select({ id: s.exams.id, name: s.exams.name }).from(s.exams).orderBy(asc(s.exams.name));
  return rows.map((r) => ({ value: r.id, label: r.name }));
}

export async function bundleOptions() {
  const rows = await getDb()
    .select({ id: s.bundles.id, title: s.bundles.title, price: s.bundles.priceInr, onSale: s.bundles.isActive })
    .from(s.bundles)
    .orderBy(asc(s.bundles.title));
  return rows.map((r) => ({ value: r.id, label: `${r.title} (₹${r.price})`, onSale: r.onSale }));
}

export type SellableItem = {
  /** The form value: see itemKey. */
  key: string;
  group: "Previous papers" | "Current affairs";
  title: string;
  href: string;
  published: boolean;
  /** Locked for students who haven't bought it. */
  paid: boolean;
  /** The bundle it is in now. */
  bundle: { id: string; title: string; buyers: number } | null;
};

/** Everything that can go in a bundle, newest first in each group, and where it is now. */
export async function sellableItems(): Promise<SellableItem[]> {
  const db = getDb();
  const [papers, years, placed, bundles, sales] = await Promise.all([
    db
      .select({ id: s.pyqPapers.id, title: s.pyqPapers.title, bundleId: s.pyqPapers.bundleId, access: s.pyqPapers.access, published: s.pyqPapers.isPublished })
      .from(s.pyqPapers)
      .orderBy(desc(s.pyqPapers.year), asc(s.pyqPapers.paperType)),
    db
      .select({ year: s.caYearEditions.year, published: s.caYearEditions.isPublished })
      .from(s.caYearEditions)
      .orderBy(desc(s.caYearEditions.year)),
    db.select().from(s.bundleItems),
    db.select({ id: s.bundles.id, title: s.bundles.title, onSale: s.bundles.isActive }).from(s.bundles),
    db
      .select({ id: s.purchases.bundleId, n: count() })
      .from(s.purchases)
      .where(and(eq(s.purchases.status, "paid"), ne(s.purchases.method, "demo")))
      .groupBy(s.purchases.bundleId),
  ]);
  const bundle = (id: string | null | undefined) => {
    const b = bundles.find((x) => x.id === id);
    return b ? { id: b.id, title: b.title, buyers: Number(sales.find((x) => x.id === b.id)?.n ?? 0) } : null;
  };
  const news = [
    { kind: "current_affairs" as const, ref: "", published: true },
    ...years.map((y) => ({ kind: "ca_year" as const, ref: String(y.year), published: y.published })),
  ];
  return [
    ...papers.map((p) => ({
      key: itemKey("paper", p.id),
      group: "Previous papers" as const,
      title: p.title,
      href: `/admin/pyq/${p.id}`,
      published: p.published,
      paid: p.access === "bundle",
      bundle: bundle(p.bundleId),
    })),
    ...news.map((i) => {
      const bundleId = placed.find((x) => x.kind === i.kind && x.ref === i.ref)?.bundleId;
      return {
        key: itemKey(i.kind, i.ref),
        group: "Current affairs" as const,
        title: describeItem(i).title,
        href: i.kind === "ca_year" ? "/admin/current-affairs/year" : "/admin/current-affairs",
        published: i.published,
        paid: bundles.some((b) => b.id === bundleId && b.onSale),
        bundle: bundle(bundleId),
      };
    }),
  ];
}

/** Objective topics with their subject, for the topic picker in the question editor and paste import. */
export async function topicChoices() {
  const rows = await getDb()
    .select({
      id: s.topics.id,
      slug: s.topics.slug,
      title: s.topics.title,
      isPublished: s.topics.isPublished,
      subjectId: s.subjects.id,
      subjectSlug: s.subjects.slug,
      subjectName: s.subjects.name,
      examSlug: s.exams.slug,
    })
    .from(s.topics)
    .innerJoin(s.subjects, eq(s.subjects.id, s.topics.subjectId))
    .innerJoin(s.exams, eq(s.exams.id, s.subjects.examId))
    .where(eq(s.subjects.kind, "objective"))
    .orderBy(asc(s.exams.name), asc(s.subjects.sortOrder), asc(s.topics.sortOrder));
  return rows;
}

/** Objective PYQ papers, newest first, for the question editor. */
export async function objectivePaperOptions() {
  const rows = await getDb()
    .select({ id: s.pyqPapers.id, year: s.pyqPapers.year, title: s.pyqPapers.title, examId: s.pyqPapers.examId })
    .from(s.pyqPapers)
    .where(eq(s.pyqPapers.paperType, "objective"))
    .orderBy(desc(s.pyqPapers.year));
  return rows.map((r) => ({ value: r.id, label: `${r.year} · ${r.title}`, year: r.year }));
}

/** Main topics (no parent), which can hold subtopics. */
export async function parentTopicOptions() {
  const rows = await getDb()
    .select({ id: s.topics.id, title: s.topics.title, subjectId: s.topics.subjectId })
    .from(s.topics)
    .where(isNull(s.topics.parentId))
    .orderBy(asc(s.topics.sortOrder), asc(s.topics.title));
  return rows.map((r) => ({ value: r.id, label: r.title, subjectId: r.subjectId }));
}

/** Pages of the site an admin can link to by name. Anything else can be typed as an address. */
export async function sitePageOptions() {
  const db = getDb();
  const [years, papers, topics] = await Promise.all([
    db.select({ year: s.caYearEditions.year }).from(s.caYearEditions).where(eq(s.caYearEditions.isPublished, true)).orderBy(desc(s.caYearEditions.year)),
    db.select({ id: s.pyqPapers.id, title: s.pyqPapers.title, year: s.pyqPapers.year, type: s.pyqPapers.paperType }).from(s.pyqPapers).where(eq(s.pyqPapers.isPublished, true)).orderBy(desc(s.pyqPapers.year)),
    db
      .select({ title: s.topics.title, slug: s.topics.slug, exam: s.exams.slug })
      .from(s.topics)
      .innerJoin(s.subjects, eq(s.subjects.id, s.topics.subjectId))
      .innerJoin(s.exams, eq(s.exams.id, s.subjects.examId))
      .where(and(eq(s.topics.isPublished, true), eq(s.exams.isActive, true)))
      .orderBy(asc(s.subjects.sortOrder), asc(s.topics.sortOrder), asc(s.topics.title)),
  ]);
  return [
    { value: "/constitution", label: "Constitution of India" },
    { value: "/guides/space", label: "India's space missions" },
    { value: "/guides/missiles", label: "Missiles of India" },
    { value: "/constitution/preamble", label: "Preamble" },
    { value: "/constitution/schedules", label: "Schedules" },
    { value: "/constitution/amendments", label: "Constitutional amendments" },
    { value: "/current-affairs", label: "Current affairs" },
    ...years.map((y) => ({ value: `/current-affairs/year/${y.year}`, label: `Current affairs ${y.year}, year-end edition` })),
    { value: "/pyq", label: "Previous year papers" },
    { value: "/pyq/analysis", label: "Topic-wise analysis" },
    ...papers.map((p) => ({ value: paperHref(p), label: p.title })),
    { value: "/kerala-high-court-assistant", label: "Kerala High Court Assistant exam guide" },
    ...topics.map((t) => ({ value: `/exams/${t.exam}/${t.slug}`, label: t.title })),
  ];
}
