import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, count, eq, inArray, sql } from "drizzle-orm";
import {
  ArrowDown,
  ArrowUp,
  CornerDownRight,
  ExternalLink,
  FileJson,
  ListChecks,
  NotebookPen,
  Network,
  Plus,
  ScrollText,
  Trash2,
} from "lucide-react";
import { z } from "zod";
import { ActionForm, CheckboxField, InlineAction, SelectField, SubmitButton, TextAreaField, TextField } from "@/components/admin/form";
import { PageHeader, Panel } from "@/components/admin/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getDb, schema as s } from "@/db";
import { deleteSubject, moveSubject, moveTopic, saveExam, saveSubject } from "@/lib/actions/admin/content";
import { cn } from "@/lib/utils";

export const metadata = { title: "Syllabus" };

type TopicRow = { id: string; subjectId: string; parentId: string | null; title: string; slug: string; isPublished: boolean; notes: number };

export default async function AdminExamPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const db = getDb();
  const [exam] = await db.select().from(s.exams).where(eq(s.exams.id, id));
  if (!exam) notFound();

  const subjects = await db.select().from(s.subjects).where(eq(s.subjects.examId, id)).orderBy(asc(s.subjects.sortOrder), asc(s.subjects.name));
  const subjectIds = subjects.map((x) => x.id);
  const topics: TopicRow[] = subjectIds.length
    ? await db
        .select({
          id: s.topics.id,
          subjectId: s.topics.subjectId,
          parentId: s.topics.parentId,
          title: s.topics.title,
          slug: s.topics.slug,
          isPublished: s.topics.isPublished,
          notes: sql<number>`length(${s.topics.contentMd})`.mapWith(Number),
        })
        .from(s.topics)
        .where(inArray(s.topics.subjectId, subjectIds))
        .orderBy(asc(s.topics.sortOrder), asc(s.topics.title))
    : [];
  const topicIds = topics.map((t) => t.id);
  const [qCounts, dqCounts] = await Promise.all([
    topicIds.length
      ? db.select({ topicId: s.questions.topicId, n: count() }).from(s.questions).where(inArray(s.questions.topicId, topicIds)).groupBy(s.questions.topicId)
      : [],
    topicIds.length
      ? db
          .select({ topicId: s.descriptiveQuestions.topicId, n: count() })
          .from(s.descriptiveQuestions)
          .where(inArray(s.descriptiveQuestions.topicId, topicIds))
          .groupBy(s.descriptiveQuestions.topicId)
      : [],
  ]);
  const qByTopic = new Map([...qCounts, ...dqCounts].map((q) => [q.topicId, Number(q.n)]));

  const totals = {
    subjects: subjects.length,
    topics: topics.filter((t) => !t.parentId).length,
    subtopics: topics.filter((t) => t.parentId).length,
    questions: [...qByTopic.values()].reduce((a, b) => a + b, 0),
  };

  return (
    <>
      <PageHeader
        title={`Syllabus: ${exam.name}`}
        description="Subjects → topics → optional subtopics. Each topic holds its study notes and its quick-check questions (students get 5 at random)."
        actions={
          <>
            <Button asChild size="sm">
              <Link href="/admin/import?type=syllabus">
                <FileJson /> Add syllabus from JSON
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href={`/exams/${exam.slug}`} target="_blank">
                <ExternalLink /> View on site
              </Link>
            </Button>
          </>
        }
      />

      <dl className="mb-6 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {(
          [
            ["Subjects", totals.subjects],
            ["Topics", totals.topics],
            ["Subtopics", totals.subtopics],
            ["Questions", totals.questions],
          ] as const
        ).map(([label, n]) => (
          <div key={label} className="rounded-xl border bg-card p-3">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="text-xl font-semibold tabular-nums">{n.toLocaleString("en-IN")}</dd>
          </div>
        ))}
      </dl>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-4">
          {subjects.length === 0 && (
            <div className="flex flex-col items-center rounded-xl border border-dashed px-4 py-12 text-center">
              <span className="inline-flex size-12 items-center justify-center rounded-full bg-primary-soft text-primary">
                <Network className="size-6" aria-hidden="true" />
              </span>
              <h2 className="mt-3 font-medium">No syllabus yet</h2>
              <p className="mt-1 max-w-sm text-sm text-muted-foreground">
                The quickest start: ask Claude for the syllabus as JSON and import it. Subjects, topics, subtopics and notes come in one go.
              </p>
              <Button asChild className="mt-4">
                <Link href="/admin/import?type=syllabus">
                  <FileJson /> Add syllabus from JSON
                </Link>
              </Button>
            </div>
          )}

          {subjects.map((sub, i) => {
            const main = topics.filter((t) => t.subjectId === sub.id && !t.parentId);
            const all = topics.filter((t) => t.subjectId === sub.id);
            const questions = all.reduce((n, t) => n + (qByTopic.get(t.id) ?? 0), 0);
            const descriptive = sub.kind === "descriptive";
            return (
              <section key={sub.id} aria-labelledby={`sub-${sub.id}`} className="rounded-xl border bg-card">
                <div className="flex flex-wrap items-start justify-between gap-2 border-b px-4 py-3 sm:px-5">
                  <div className="min-w-0">
                    <h2 id={`sub-${sub.id}`} className="font-medium">
                      <span className="text-muted-foreground tabular-nums">{i + 1}.</span> {sub.name}
                    </h2>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
                      <span className="font-mono text-xs">{sub.slug}</span>
                      {sub.marks !== null && <span>· {sub.marks} marks</span>}
                      <span>
                        · {main.length} {descriptive ? "writing types" : "topics"}
                      </span>
                      <span>· {questions} questions</span>
                      {descriptive && <Badge variant="review">Descriptive</Badge>}
                    </p>
                  </div>
                  <div className="flex items-center">
                    <InlineAction action={moveSubject} fields={{ id: sub.id, dir: "up" }} size="icon-sm" title="Move up">
                      <ArrowUp />
                      <span className="sr-only">Move {sub.name} up</span>
                    </InlineAction>
                    <InlineAction action={moveSubject} fields={{ id: sub.id, dir: "down" }} size="icon-sm" title="Move down">
                      <ArrowDown />
                      <span className="sr-only">Move {sub.name} down</span>
                    </InlineAction>
                  </div>
                </div>

                {main.length === 0 ? (
                  <p className="px-4 py-4 text-sm text-muted-foreground sm:px-5">No topics yet.</p>
                ) : (
                  <ul className="divide-y">
                    {main.map((t) => {
                      const subs = all.filter((c) => c.parentId === t.id);
                      return (
                        <li key={t.id}>
                          <TopicLine
                            t={t}
                            questions={qByTopic.get(t.id) ?? 0}
                            canHaveSubtopics={!descriptive}
                          />
                          {subs.length > 0 && (
                            <ul className="pb-1">
                              {subs.map((c) => (
                                <li key={c.id}>
                                  <TopicLine t={c} questions={qByTopic.get(c.id) ?? 0} sub />
                                </li>
                              ))}
                            </ul>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}

                <div className="flex flex-wrap items-center gap-2 border-t px-4 py-3 sm:px-5">
                  <Button asChild variant="soft" size="sm">
                    <Link href={`/admin/topics/new?subject=${sub.id}`}>
                      <Plus /> {descriptive ? "Add writing type" : "Add topic"}
                    </Link>
                  </Button>
                  {descriptive && (
                    <Button asChild variant="ghost" size="sm">
                      <Link href="/admin/descriptive">
                        <NotebookPen /> Writing guides &amp; questions
                      </Link>
                    </Button>
                  )}
                  <details className="group w-full">
                    <summary className="cursor-pointer text-sm font-medium text-muted-foreground hover:text-foreground">Edit subject</summary>
                    <SubjectFields examId={exam.id} subject={sub} />
                    <div className="mt-4 border-t pt-3">
                      <InlineAction
                        action={deleteSubject}
                        fields={{ id: sub.id }}
                        variant="ghost"
                        confirm={`Delete "${sub.name}" and all its topics and questions?`}
                        className="text-danger-soft-foreground"
                      >
                        <Trash2 /> Delete subject
                      </InlineAction>
                    </div>
                  </details>
                </div>
              </section>
            );
          })}
        </div>

        <aside className="space-y-4">
          <Panel title="Add with JSON" description="Copy a prompt for Claude on the next page, then paste its answer.">
            <ul className="-my-1 space-y-1">
              {(
                [
                  ["syllabus", Network, "Syllabus", "Subjects, topics, subtopics, notes"],
                  ["questions", ListChecks, "Questions", "Quick-check questions for topics"],
                  ["pyq", ScrollText, "Previous paper", "A full objective paper"],
                ] as const
              ).map(([type, Icon, label, hint]) => (
                <li key={type}>
                  <Link href={`/admin/import?type=${type}`} className="-mx-2 flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-muted">
                    <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary">
                      <Icon className="size-4" aria-hidden="true" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-medium">{label}</span>
                      <span className="block text-xs text-muted-foreground">{hint}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </Panel>

          <details className="group rounded-xl border bg-card">
            <summary className="cursor-pointer px-4 py-3 font-medium">Add a subject by hand</summary>
            <div className="border-t px-4 pb-4">
              <SubjectFields examId={exam.id} />
            </div>
          </details>

          <details className="group rounded-xl border bg-card">
            <summary className="cursor-pointer px-4 py-3 font-medium">Exam settings</summary>
            <div className="border-t px-4 py-4">
              <ActionForm action={saveExam} className="space-y-4">
                <input type="hidden" name="id" value={exam.id} />
                <TextField name="name" label="Name" defaultValue={exam.name} />
                <TextField name="slug" label="URL slug" defaultValue={exam.slug} hint="Changing this changes public URLs." />
                <TextAreaField name="description" label="Description" rows={4} defaultValue={exam.description} />
                <CheckboxField name="isActive" label="Visible on the site" defaultChecked={exam.isActive} />
                <SubmitButton>Save exam</SubmitButton>
              </ActionForm>
              <p className="mt-4 text-sm">
                <Link href="/admin/exams?all=1" className="font-medium text-primary hover:underline">
                  All exams / add an exam
                </Link>
              </p>
            </div>
          </details>
        </aside>
      </div>
    </>
  );
}

function TopicLine({
  t,
  questions,
  sub = false,
  canHaveSubtopics = false,
}: {
  t: TopicRow;
  questions: number;
  sub?: boolean;
  canHaveSubtopics?: boolean;
}) {
  const kind = sub ? "subtopic" : "topic";
  return (
    <div className={cn("flex items-center gap-2 py-2 pr-2 sm:pr-3", sub ? "pl-8 sm:pl-10" : "pl-4 sm:pl-5")}>
      {sub && <CornerDownRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />}
      <Link href={`/admin/topics/${t.id}`} className="group min-w-0 flex-1">
        <span className={cn("block truncate group-hover:text-primary", sub ? "text-sm" : "font-medium")}>{t.title}</span>
        <span className="flex flex-wrap gap-x-2 text-xs text-muted-foreground">
          <span>{questions} questions</span>
          {t.notes === 0 ? <span className="text-warning-soft-foreground">· no notes yet</span> : <span>· notes</span>}
        </span>
      </Link>
      {!t.isPublished && <Badge variant="warning">Draft</Badge>}
      {canHaveSubtopics && (
        <Button asChild variant="ghost" size="icon-sm" title="Add a subtopic">
          <Link href={`/admin/topics/new?parent=${t.id}`}>
            <Plus />
            <span className="sr-only">Add a subtopic to {t.title}</span>
          </Link>
        </Button>
      )}
      <InlineAction action={moveTopic} fields={{ id: t.id, dir: "up" }} size="icon-sm" title="Move up">
        <ArrowUp />
        <span className="sr-only">
          Move {kind} {t.title} up
        </span>
      </InlineAction>
      <InlineAction action={moveTopic} fields={{ id: t.id, dir: "down" }} size="icon-sm" title="Move down">
        <ArrowDown />
        <span className="sr-only">
          Move {kind} {t.title} down
        </span>
      </InlineAction>
    </div>
  );
}

function SubjectFields({ examId, subject }: { examId: string; subject?: typeof s.subjects.$inferSelect }) {
  return (
    <ActionForm action={saveSubject} className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2" resetOnSuccess={!subject}>
      {subject && <input type="hidden" name="id" value={subject.id} />}
      <input type="hidden" name="examId" value={examId} />
      <TextField name="name" label="Subject name" placeholder="General English" defaultValue={subject?.name} className="sm:col-span-2" />
      <TextField
        name="slug"
        label="Slug"
        placeholder={subject ? undefined : "From the name"}
        defaultValue={subject?.slug}
        hint="Used in JSON files."
      />
      <TextField name="marks" label="Marks" inputMode="numeric" defaultValue={subject?.marks ?? ""} hint="Blank for descriptive." />
      <SelectField
        name="kind"
        label="Type"
        className="sm:col-span-2"
        defaultValue={subject?.kind ?? "objective"}
        options={[
          { value: "objective", label: "Objective (MCQ topics)" },
          { value: "descriptive", label: "Descriptive (writing types)" },
        ]}
      />
      <SubmitButton size="sm" className="justify-self-start">
        {subject ? "Save subject" : "Add subject"}
      </SubmitButton>
    </ActionForm>
  );
}
