import Link from "next/link";
import { and, count, desc, eq, isNull, sql } from "drizzle-orm";
import { AlertTriangle, ExternalLink, FileJson, History, Pencil, PenLine, Plus, ScrollText } from "lucide-react";
import { PageHeader } from "@/components/admin/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getDb, schema as s } from "@/db";
import { paperWarnings } from "@/lib/admin/pyq";
import { cn } from "@/lib/utils";

export const metadata = { title: "Previous papers" };

export default async function AdminPyqPage() {
  const db = getDb();
  const [papers, [{ n: unlinked }]] = await Promise.all([
    db
      .select({
        p: s.pyqPapers,
        testId: s.tests.id,
        testPublished: s.tests.isPublished,
        bundle: s.bundles.title,
        attempts: sql<number>`(select count(*) from ${s.attempts} where ${s.attempts.testId} = ${s.tests.id})`.mapWith(Number),
      })
      .from(s.pyqPapers)
      .leftJoin(s.tests, eq(s.tests.pyqPaperId, s.pyqPapers.id))
      .leftJoin(s.bundles, eq(s.bundles.id, s.pyqPapers.bundleId))
      .orderBy(desc(s.pyqPapers.year), s.pyqPapers.paperType),
    db.select({ n: count() }).from(s.questions).where(and(eq(s.questions.source, "pyq"), isNull(s.questions.pyqPaperId))),
  ]);
  const warnings = await Promise.all(papers.map((r) => paperWarnings(r.p.id, r.p.paperType)));

  return (
    <>
      <PageHeader
        title="Previous-year papers"
        description="Each paper becomes a full timed test, a browsable paper and a column in the topic analysis."
        actions={
          <>
            <Button asChild variant="outline" size="sm">
              <Link href="/admin/import?type=pyq">
                <FileJson /> Import a paper
              </Link>
            </Button>
            <Button asChild size="sm">
              <Link href="/admin/pyq/new">
                <Plus /> New paper
              </Link>
            </Button>
          </>
        }
      />
      {Number(unlinked) > 0 && (
        <p className="mb-4 flex items-start gap-2 rounded-xl bg-warning-soft p-3 text-sm text-warning-soft-foreground">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>
            {unlinked} PYQ question{Number(unlinked) === 1 ? " isn't" : "s aren't"} linked to a paper, so the analysis doesn&apos;t count{" "}
            {Number(unlinked) === 1 ? "it" : "them"}.{" "}
            <Link href="/admin/questions?source=pyq" className="font-medium underline">Review PYQ questions</Link>
          </span>
        </p>
      )}
      {papers.length === 0 ? (
        <div className="flex flex-col items-center rounded-xl border border-dashed px-4 py-12 text-center">
          <span className="inline-flex size-12 items-center justify-center rounded-full bg-primary-soft text-primary">
            <History className="size-6" aria-hidden="true" />
          </span>
          <h2 className="mt-3 font-medium">No papers yet</h2>
          <p className="mt-1 max-w-sm text-sm text-muted-foreground">
            Ask Claude to turn a question paper into JSON, then import it: the paper, its questions and the timed test come in one go.
          </p>
          <Button asChild className="mt-4">
            <Link href="/admin/import?type=pyq">
              <FileJson /> Import a paper
            </Link>
          </Button>
        </div>
      ) : (
        <ul className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2 2xl:grid-cols-3">
          {papers.map(({ p, testPublished, bundle, attempts }, i) => {
            const objective = p.paperType === "objective";
            const TypeIcon = objective ? ScrollText : PenLine;
            const problems = warnings[i].items.length;
            const status = !p.isPublished
              ? { label: "Hidden", tone: "bg-muted text-muted-foreground" }
              : testPublished
                ? { label: "Live", tone: "bg-success-soft text-success-soft-foreground" }
                : { label: "No test yet", tone: "bg-warning-soft text-warning-soft-foreground" };
            return (
              <li key={p.id} className="flex flex-col rounded-xl border bg-card transition-colors hover:border-primary/40">
                <Link href={`/admin/pyq/${p.id}`} className="group flex-1 p-4 sm:p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span
                        className={cn(
                          "inline-flex size-11 shrink-0 items-center justify-center rounded-xl",
                          objective ? "bg-primary-soft text-primary" : "bg-review-soft text-review-soft-foreground",
                        )}
                      >
                        <TypeIcon className="size-5" aria-hidden="true" />
                      </span>
                      <span>
                        <span className="block font-display text-2xl leading-none font-semibold tabular-nums">{p.year}</span>
                        <span className="mt-1 block text-xs font-medium tracking-wide text-muted-foreground uppercase">
                          {objective ? "Objective" : "Descriptive"}
                        </span>
                      </span>
                    </div>
                    <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-medium", status.tone)}>{status.label}</span>
                  </div>

                  <h2 className="mt-4 line-clamp-2 font-medium group-hover:text-primary">{p.title}</h2>

                  <dl className="mt-4 grid grid-cols-3 gap-2 text-sm">
                    {(
                      [
                        ["Questions", warnings[i].questionCount],
                        ["Minutes", p.durationMinutes],
                        ["Attempts", attempts ?? 0],
                      ] as const
                    ).map(([label, n]) => (
                      <div key={label} className="rounded-lg bg-muted px-3 py-2">
                        <dt className="text-xs text-muted-foreground">{label}</dt>
                        <dd className="font-medium tabular-nums">{n}</dd>
                      </div>
                    ))}
                  </dl>

                  <p className="mt-3 flex flex-wrap items-center gap-1.5 text-sm">
                    {p.access === "free" ? <Badge variant="success">{bundle ? `Free for now · ${bundle}` : "Free"}</Badge> : <Badge variant="primary">Paid · {bundle ?? "no bundle"}</Badge>}
                    {problems > 0 && (
                      <Badge variant="warning">
                        <AlertTriangle /> {problems} to check
                      </Badge>
                    )}
                  </p>
                </Link>

                <div className="flex flex-wrap items-center gap-1 border-t px-3 py-2 sm:px-4">
                  <Button asChild variant="ghost" size="sm">
                    <Link href={`/admin/pyq/${p.id}`}>
                      <Pencil /> Edit
                    </Link>
                  </Button>
                  <Button asChild variant="ghost" size="sm">
                    <a href={`/admin/export?type=${objective ? "pyq" : "descriptive"}&paper=${p.id}`} download>
                      <FileJson /> Export
                    </a>
                  </Button>
                  {p.isPublished && (
                    <Button asChild variant="ghost" size="sm" className="ml-auto">
                      <Link href={`/pyq/${p.id}`} target="_blank">
                        <ExternalLink /> View
                      </Link>
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
