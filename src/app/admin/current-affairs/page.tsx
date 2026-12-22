import Link from "next/link";
import { and, asc, count, desc, eq, ilike, inArray, or, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { z } from "zod";
import { CaQueue, type QueueItem } from "@/components/admin/current-affairs/ca-queue";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { getDb, schema as s } from "@/db";
import { CA_CATEGORIES, CA_CATEGORY_LABELS } from "@/lib/ca/constants";

const PAGE_SIZE = 40;

const filterSchema = z.object({
  status: z.enum(["draft", "published", "rejected", "all"]).optional().catch(undefined),
  category: z.enum(CA_CATEGORIES).optional().catch(undefined),
  q: z.string().trim().max(200).optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(10_000).optional().catch(undefined),
});

export default async function CurrentAffairsQueuePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string>>;
}) {
  const f = filterSchema.parse(await searchParams);
  const status = f.status ?? "draft";
  const page = f.page ?? 1;

  const where: SQL[] = [];
  if (status !== "all") where.push(eq(s.caItems.status, status));
  if (f.category) where.push(eq(s.caItems.category, f.category));
  if (f.q) {
    const term = `%${f.q.replace(/[%_\\]/g, "\\$&")}%`;
    where.push(or(ilike(s.caItems.title, term), ilike(s.caItems.summaryMd, term))!);
  }
  const cond = where.length ? and(...where) : undefined;

  const db = getDb();
  const src = alias(s.caSources, "src");
  const [[{ n: total }], statusCounts, rows] = await Promise.all([
    db.select({ n: count() }).from(s.caItems).where(cond),
    db.select({ status: s.caItems.status, n: count() }).from(s.caItems).groupBy(s.caItems.status),
    db
      .select({
        id: s.caItems.id,
        title: s.caItems.title,
        summaryMd: s.caItems.summaryMd,
        category: s.caItems.category,
        eventDate: s.caItems.eventDate,
        examTags: s.caItems.examTags,
        sourceName: s.caItems.sourceName,
        sourceUrl: s.caItems.sourceUrl,
        status: s.caItems.status,
        createdBy: s.caItems.createdBy,
        rawTitle: s.caRawItems.title,
        rawLink: s.caRawItems.link,
        rawSummary: s.caRawItems.rawSummary,
        aiReason: s.caRawItems.aiReason,
        rawSource: src.name,
      })
      .from(s.caItems)
      .leftJoin(s.caRawItems, eq(s.caRawItems.id, s.caItems.rawItemId))
      .leftJoin(src, eq(src.id, s.caRawItems.sourceId))
      .where(cond)
      .orderBy(desc(s.caItems.eventDate), desc(s.caItems.createdAt))
      .limit(PAGE_SIZE)
      .offset((page - 1) * PAGE_SIZE),
  ]);

  const questions = rows.length
    ? await db
        .select()
        .from(s.caQuestions)
        .where(inArray(s.caQuestions.caItemId, rows.map((r) => r.id)))
        .orderBy(asc(s.caQuestions.createdAt))
    : [];

  const items: QueueItem[] = rows.map((r) => ({
    id: r.id,
    title: r.title,
    summaryMd: r.summaryMd,
    category: r.category,
    eventDate: r.eventDate,
    examTags: r.examTags,
    sourceName: r.sourceName,
    sourceUrl: r.sourceUrl,
    status: r.status,
    createdBy: r.createdBy,
    original: r.rawTitle
      ? { title: r.rawTitle, link: r.rawLink, summary: r.rawSummary ?? "", aiReason: r.aiReason, source: r.rawSource ?? r.sourceName }
      : null,
    questions: questions
      .filter((q) => q.caItemId === r.id)
      .map((q) => ({
        id: q.id,
        questionText: q.questionText,
        optionA: q.optionA,
        optionB: q.optionB,
        optionC: q.optionC,
        optionD: q.optionD,
        correctOption: q.correctOption,
        explanation: q.explanation,
        status: q.status,
      })),
  }));

  const counts = Object.fromEntries(statusCounts.map((c) => [c.status, Number(c.n)])) as Record<string, number>;
  const pages = Math.max(1, Math.ceil(Number(total) / PAGE_SIZE));
  const qs = (overrides: Record<string, string | number | undefined>) => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...f, status, ...overrides })) if (v !== undefined && v !== "") params.set(k, String(v));
    return `/admin/current-affairs?${params.toString()}`;
  };
  const statusTabs = [
    { value: "draft", label: "Drafts", n: counts.draft ?? 0 },
    { value: "published", label: "Published", n: counts.published ?? 0 },
    { value: "rejected", label: "Rejected", n: counts.rejected ?? 0 },
    { value: "all", label: "All", n: Object.values(counts).reduce((a, b) => a + b, 0) },
  ];

  return (
    <>
      <nav aria-label="Filter by status" className="mb-3">
        <ul className="flex flex-wrap gap-1.5">
          {statusTabs.map((t) => (
            <li key={t.value}>
              <Link
                href={qs({ status: t.value, page: undefined })}
                aria-current={status === t.value ? "page" : undefined}
                className={
                  status === t.value
                    ? "inline-flex h-9 items-center gap-1.5 rounded-full bg-primary px-3.5 text-sm font-medium text-primary-foreground"
                    : "inline-flex h-9 items-center gap-1.5 rounded-full border bg-card px-3.5 text-sm font-medium text-muted-foreground hover:text-foreground"
                }
              >
                {t.label} <span className="tabular-nums">{t.n}</span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <form
        method="get"
        className="mb-4 grid grid-cols-[minmax(0,1fr)] gap-2 rounded-xl border bg-card p-3 sm:grid-cols-[2fr_1fr_auto] [&>*]:min-w-0"
      >
        <input type="hidden" name="status" value={status} />
        <label className="sr-only" htmlFor="ca-q">Search</label>
        <Input id="ca-q" name="q" placeholder="Search titles and summaries…" defaultValue={f.q} className="h-10" />
        <Select
          name="category"
          aria-label="Category"
          size="sm"
          defaultValue={f.category ?? ""}
          emptyLabel="All categories"
          options={CA_CATEGORIES.map((c) => ({ value: c, label: CA_CATEGORY_LABELS[c] }))}
        />
        <div className="flex gap-2">
          <Button type="submit" size="sm" className="h-10">Filter</Button>
          <Button asChild variant="ghost" size="sm" className="h-10">
            <Link href={`/admin/current-affairs?status=${status}`}>Reset</Link>
          </Button>
        </div>
      </form>

      <CaQueue items={items} status={status} />

      {pages > 1 && (
        <nav aria-label="Pagination" className="mt-4 flex items-center justify-between text-sm">
          {page > 1 ? <Link className="font-medium text-primary hover:underline" href={qs({ page: page - 1 })}>← Newer</Link> : <span />}
          <span className="text-muted-foreground">Page {page} of {pages}</span>
          {page < pages ? <Link className="font-medium text-primary hover:underline" href={qs({ page: page + 1 })}>Older →</Link> : <span />}
        </nav>
      )}
    </>
  );
}
