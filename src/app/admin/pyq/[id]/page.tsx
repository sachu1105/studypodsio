import Link from "next/link";
import { notFound } from "next/navigation";
import { count, eq } from "drizzle-orm";
import { AlertTriangle, ExternalLink, FileJson, Plus, RefreshCw, Trash2 } from "lucide-react";
import { z } from "zod";
import { InlineAction } from "@/components/admin/form";
import { PageHeader, Panel } from "@/components/admin/page-header";
import { PaperForm } from "@/components/admin/paper-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getDb, schema as s } from "@/db";
import { deletePaper, resyncPaper } from "@/lib/actions/admin/pyq";
import { paperQuestions, paperWarnings } from "@/lib/admin/pyq";
import { bundleOptions, examOptions } from "@/lib/admin/queries";

export const metadata = { title: "Edit paper" };

export default async function AdminPaperPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const db = getDb();
  const [paper] = await db.select().from(s.pyqPapers).where(eq(s.pyqPapers.id, id));
  if (!paper) notFound();
  const [exams, bundles, questions, [test]] = await Promise.all([
    examOptions(),
    bundleOptions(),
    paperQuestions(id, paper.paperType),
    db.select({ id: s.tests.id, isPublished: s.tests.isPublished }).from(s.tests).where(eq(s.tests.pyqPaperId, id)),
  ]);
  const warnings = await paperWarnings(id, paper.paperType, questions);
  const [{ n: attempts }] = test
    ? await db.select({ n: count() }).from(s.attempts).where(eq(s.attempts.testId, test.id))
    : [{ n: 0 }];
  const objective = paper.paperType === "objective";
  const nextNo = Math.max(0, ...questions.map((q) => q.no ?? 0)) + 1;
  const editHref = (qid: string) => (objective ? `/admin/questions/${qid}` : `/admin/descriptive/questions/${qid}`);
  const addHref = objective ? `/admin/questions/new?paper=${id}` : `/admin/descriptive/questions/new?paper=${id}`;

  return (
    <>
      <PageHeader
        title={`${paper.year} · ${paper.title}`}
        back={{ href: "/admin/pyq", label: "Previous papers" }}
        actions={
          <>
            <Button asChild variant="outline" size="sm">
              <Link href={`/pyq/${id}`} target="_blank">
                <ExternalLink /> View on site
              </Link>
            </Button>
            <Button asChild variant="ghost" size="sm">
              <a href={`/admin/export?type=${objective ? "pyq" : "descriptive"}&paper=${id}`} download>
                <FileJson /> Export JSON
              </a>
            </Button>
          </>
        }
      />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          {warnings.items.length > 0 && (
            <div className="rounded-xl bg-warning-soft p-4 text-sm text-warning-soft-foreground">
              <p className="flex items-center gap-2 font-medium">
                <AlertTriangle className="size-4" aria-hidden="true" /> Check before students rely on this paper
              </p>
              <ul className="mt-2 list-disc space-y-1 pl-5">
                {warnings.items.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            </div>
          )}
          <Panel
            title={`Questions (${questions.length})`}
            description={
              test
                ? `Full test: ${warnings.questionCount} questions, ${test.isPublished ? "live" : "not live"}${Number(attempts) ? ` · ${attempts} attempts (order and timing frozen)` : ""}`
                : undefined
            }
            actions={
              <div className="flex gap-1">
                <InlineAction action={resyncPaper} fields={{ id }} title="Rebuild the full test from the questions">
                  <RefreshCw /> Sync test
                </InlineAction>
                <Button asChild size="sm">
                  <Link href={addHref}>
                    <Plus /> Add Q{nextNo}
                  </Link>
                </Button>
              </div>
            }
          >
            {questions.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No questions yet. Add them one by one, or{" "}
                <Link href={`/admin/import?type=${objective ? "pyq" : "descriptive"}`} className="font-medium text-primary hover:underline">
                  import the paper as JSON
                </Link>
                .
              </p>
            ) : (
              <ol className="-my-1 divide-y">
                {questions.map((q) => (
                  <li key={q.id}>
                    <Link href={editHref(q.id)} className="flex items-start gap-3 py-2 hover:text-primary">
                      <span className="w-9 shrink-0 font-semibold tabular-nums">{q.no ? `Q${q.no}` : "–"}</span>
                      <span className="min-w-0 flex-1">
                        <span className="line-clamp-1">{q.text}</span>
                        <span className="mt-0.5 flex flex-wrap gap-1.5 text-xs text-muted-foreground">
                          {q.topic}
                          {!q.topicPublished && <Badge variant="warning">Topic hidden</Badge>}
                          {!q.isVerified && <Badge variant="warning">Unverified</Badge>}
                          {!q.isPublished && <Badge>Hidden</Badge>}
                          {q.isOutdated && <Badge variant="review">Outdated</Badge>}
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ol>
            )}
          </Panel>
        </div>
        <div className="space-y-4">
          <Panel title="Paper details">
            <PaperForm paper={paper} exams={exams} bundles={bundles} />
          </Panel>
          <section className="rounded-xl border border-danger/30 p-4 sm:p-5">
            <h2 className="font-medium text-danger">Delete paper</h2>
            {Number(attempts) === 0 ? (
              <>
                <p className="mt-1 text-sm text-muted-foreground">Removes the paper and its full test. The questions stay in the question bank.</p>
                <div className="mt-3">
                  <InlineAction
                    action={deletePaper}
                    fields={{ id }}
                    variant="danger"
                    confirm="Delete this paper and its full test? Its questions stay in the question bank."
                  >
                    <Trash2 /> Delete paper
                  </InlineAction>
                </div>
              </>
            ) : (
              <p className="mt-1 text-sm text-muted-foreground">
                Students have taken its full test, so it can&apos;t be deleted. Untick Published instead; their results are kept.
              </p>
            )}
          </section>
        </div>
      </div>
    </>
  );
}
