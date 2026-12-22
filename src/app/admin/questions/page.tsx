import Link from "next/link";
import { and, count, desc, eq, ilike, or, type SQL } from "drizzle-orm";
import { Check, ClipboardPaste, Eye, EyeOff, FileJson, Plus, ShieldCheck, Upload } from "lucide-react";
import { z } from "zod";
import { InlineAction } from "@/components/admin/form";
import { PageHeader } from "@/components/admin/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { getDb, schema as s } from "@/db";
import { setQuestionFlag } from "@/lib/actions/admin/questions";
import { topicOptions } from "@/lib/admin/queries";

export const metadata = { title: "Questions" };

const PAGE_SIZE = 50;

const filterSchema = z.object({
  q: z.string().trim().max(200).optional().catch(undefined),
  topic: z.uuid().optional().catch(undefined),
  source: z.enum(["manual", "ai", "pyq"]).optional().catch(undefined),
  verified: z.enum(["yes", "no"]).optional().catch(undefined),
  published: z.enum(["yes", "no"]).optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(10_000).optional().catch(undefined),
});

export default async function AdminQuestionsPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const f = filterSchema.parse(await searchParams);
  const page = f.page ?? 1;

  const where: SQL[] = [];
  if (f.q) {
    const term = `%${f.q.replace(/[%_\\]/g, "\\$&")}%`;
    where.push(or(ilike(s.questions.questionText, term), ilike(s.questions.explanationMd, term))!);
  }
  if (f.topic) where.push(eq(s.questions.topicId, f.topic));
  if (f.source) where.push(eq(s.questions.source, f.source));
  if (f.verified) where.push(eq(s.questions.isVerified, f.verified === "yes"));
  if (f.published) where.push(eq(s.questions.isPublished, f.published === "yes"));
  const cond = where.length ? and(...where) : undefined;

  const db = getDb();
  const [topics, [{ n: total }], rows] = await Promise.all([
    topicOptions(),
    db.select({ n: count() }).from(s.questions).where(cond),
    db
      .select({
        id: s.questions.id,
        text: s.questions.questionText,
        source: s.questions.source,
        pyqYear: s.questions.pyqYear,
        isVerified: s.questions.isVerified,
        isPublished: s.questions.isPublished,
        topic: s.topics.title,
      })
      .from(s.questions)
      .innerJoin(s.topics, eq(s.topics.id, s.questions.topicId))
      .where(cond)
      .orderBy(desc(s.questions.createdAt), desc(s.questions.id))
      .limit(PAGE_SIZE)
      .offset((page - 1) * PAGE_SIZE),
  ]);
  const pages = Math.max(1, Math.ceil(Number(total) / PAGE_SIZE));

  const qs = (overrides: Record<string, string | number | undefined>) => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...f, ...overrides })) if (v !== undefined && v !== "") params.set(k, String(v));
    const str = params.toString();
    return str ? `/admin/questions?${str}` : "/admin/questions";
  };

  return (
    <>
      <PageHeader
        title="Questions"
        description={`${total} matching`}
        actions={
          <>
            <Button asChild variant="ghost" size="sm">
              <Link href="/admin/questions/import">
                <Upload /> CSV
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href="/admin/import">
                <FileJson /> Import JSON
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href="/admin/questions/paste">
                <ClipboardPaste /> Paste
              </Link>
            </Button>
            <Button asChild size="sm">
              <Link href={`/admin/questions/new${f.topic ? `?topic=${f.topic}` : ""}`}>
                <Plus /> New question
              </Link>
            </Button>
          </>
        }
      />

      <form method="get" className="mb-4 grid grid-cols-[minmax(0,1fr)] gap-2 rounded-xl border bg-card p-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,2fr)_minmax(0,1.6fr)_repeat(3,minmax(9.5rem,1fr))_auto] [&>*]:min-w-0">
        <label className="sr-only" htmlFor="q">Search</label>
        <Input id="q" name="q" placeholder="Search question text…" defaultValue={f.q} className="h-10" />
        <Select name="topic" aria-label="Topic" size="sm" defaultValue={f.topic ?? ""} emptyLabel="All topics" options={topics} />
        <Select
          name="source"
          aria-label="Source"
          size="sm"
          defaultValue={f.source ?? ""}
          emptyLabel="Any source"
          options={[
            { value: "manual", label: "Manual" },
            { value: "pyq", label: "PYQ" },
            { value: "ai", label: "AI" },
          ]}
        />
        <Select
          name="verified"
          aria-label="Verified"
          size="sm"
          defaultValue={f.verified ?? ""}
          emptyLabel="Verified: any"
          options={[
            { value: "yes", label: "Verified" },
            { value: "no", label: "Unverified" },
          ]}
        />
        <Select
          name="published"
          aria-label="Published"
          size="sm"
          defaultValue={f.published ?? ""}
          emptyLabel="Published: any"
          options={[
            { value: "yes", label: "Published" },
            { value: "no", label: "Hidden" },
          ]}
        />
        <div className="flex gap-2">
          <Button type="submit" size="sm" className="h-10">Filter</Button>
          <Button asChild variant="ghost" size="sm" className="h-10">
            <Link href="/admin/questions">Reset</Link>
          </Button>
        </div>
      </form>

      {rows.length === 0 ? (
        <div className="rounded-xl border border-dashed p-10 text-center text-muted-foreground">No questions match.</div>
      ) : (
        <ul className="divide-y rounded-xl border bg-card">
          {rows.map((r) => (
            <li key={r.id} className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:gap-4 sm:px-4">
              <Link href={`/admin/questions/${r.id}`} className="min-w-0 flex-1 hover:text-primary">
                <span className="line-clamp-2 font-medium whitespace-pre-line">{r.text}</span>
                <span className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                  <span>{r.topic}</span>
                  <Badge variant={r.source === "ai" ? "review" : r.source === "pyq" ? "primary" : "neutral"}>
                    {r.source.toUpperCase()}
                    {r.pyqYear ? ` ${r.pyqYear}` : ""}
                  </Badge>
                  {!r.isVerified && <Badge variant="warning">Unverified</Badge>}
                  {!r.isPublished && <Badge>Hidden</Badge>}
                </span>
              </Link>
              <div className="flex shrink-0 gap-1">
                <InlineAction
                  action={setQuestionFlag}
                  fields={{ id: r.id, field: "isVerified", value: String(!r.isVerified) }}
                  variant={r.isVerified ? "ghost" : "soft"}
                  title={r.isVerified ? "Mark unverified" : "Mark verified"}
                >
                  {r.isVerified ? <ShieldCheck className="text-success" /> : <Check />}
                  {r.isVerified ? "Verified" : "Verify"}
                </InlineAction>
                <InlineAction
                  action={setQuestionFlag}
                  fields={{ id: r.id, field: "isPublished", value: String(!r.isPublished) }}
                  title={r.isPublished ? "Hide" : "Publish"}
                  size="icon-sm"
                >
                  {r.isPublished ? <Eye /> : <EyeOff />}
                  <span className="sr-only">{r.isPublished ? "Hide question" : "Publish question"}</span>
                </InlineAction>
              </div>
            </li>
          ))}
        </ul>
      )}

      {pages > 1 && (
        <nav aria-label="Pagination" className="mt-4 flex items-center justify-between text-sm">
          {page > 1 ? <Link className="font-medium text-primary hover:underline" href={qs({ page: page - 1 })}>← Previous</Link> : <span />}
          <span className="text-muted-foreground">Page {page} of {pages}</span>
          {page < pages ? <Link className="font-medium text-primary hover:underline" href={qs({ page: page + 1 })}>Next →</Link> : <span />}
        </nav>
      )}
    </>
  );
}
