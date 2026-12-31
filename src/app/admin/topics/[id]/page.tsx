import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, count, eq } from "drizzle-orm";
import { CornerDownRight, FileText, Plus, Trash2 } from "lucide-react";
import { z } from "zod";
import { InlineAction } from "@/components/admin/form";
import { PageHeader, Panel } from "@/components/admin/page-header";
import { PdfUpload } from "@/components/admin/pdf-upload";
import { TopicEditor } from "@/components/admin/topic-editor";
import { Button } from "@/components/ui/button";
import { getDb, schema as s } from "@/db";
import { deleteTopic, deleteTopicFile } from "@/lib/actions/admin/content";
import { readTopicLinks } from "@/lib/topic-links";
import { Badge } from "@/components/ui/badge";
import { parentTopicOptions, sitePageOptions, subjectOptions } from "@/lib/admin/queries";

export const metadata = { title: "Edit topic" };

export default async function AdminTopicPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const db = getDb();
  const [row] = await db
    .select({ topic: s.topics, examId: s.subjects.examId, examSlug: s.exams.slug })
    .from(s.topics)
    .innerJoin(s.subjects, eq(s.subjects.id, s.topics.subjectId))
    .innerJoin(s.exams, eq(s.exams.id, s.subjects.examId))
    .where(eq(s.topics.id, id));
  if (!row) notFound();
  const { topic } = row;

  const [subjects, parents, pages, children, files, [{ n: questionCount }]] = await Promise.all([
    subjectOptions(),
    parentTopicOptions(),
    sitePageOptions(),
    db
      .select({ id: s.topics.id, title: s.topics.title, isPublished: s.topics.isPublished })
      .from(s.topics)
      .where(eq(s.topics.parentId, id))
      .orderBy(asc(s.topics.sortOrder), asc(s.topics.title)),
    db.select().from(s.topicFiles).where(eq(s.topicFiles.topicId, id)).orderBy(asc(s.topicFiles.createdAt)),
    db.select({ n: count() }).from(s.questions).where(eq(s.questions.topicId, id)),
  ]);

  const parent = topic.parentId ? parents.find((p) => p.value === topic.parentId) : null;

  return (
    <>
      <PageHeader
        title={topic.title}
        description={parent ? `Subtopic of ${parent.label}` : children.length ? `Main topic with ${children.length} subtopic${children.length === 1 ? "" : "s"}` : undefined}
        back={parent ? { href: `/admin/topics/${parent.value}`, label: parent.label } : { href: `/admin/exams/${row.examId}`, label: "Syllabus" }}
        actions={
          <>
            <Button asChild variant="outline" size="sm">
              <Link href={`/admin/questions?topic=${topic.id}`}>Questions ({questionCount})</Link>
            </Button>
            {topic.isPublished && (
              <Button asChild variant="outline" size="sm">
                <Link href={`/exams/${row.examSlug}/${topic.slug}`} target="_blank">View on site</Link>
              </Button>
            )}
          </>
        }
      />
      <div className="space-y-6">
        <Panel>
          <TopicEditor
            topic={{
              id: topic.id,
              subjectId: topic.subjectId,
              parentId: topic.parentId,
              title: topic.title,
              slug: topic.slug,
              contentMd: topic.contentMd,
              isPublished: topic.isPublished,
              links: readTopicLinks(topic.links),
            }}
            pages={pages}
            subjects={subjects}
            parents={parents}
            hasSubtopics={children.length > 0}
          />
        </Panel>

        {!topic.parentId && (
          <Panel
            title="Subtopics"
            description="Optional. Split a big topic into smaller parts, each with its own notes, questions and tests."
            actions={
              <Button asChild variant="soft" size="sm">
                <Link href={`/admin/topics/new?parent=${topic.id}`}>
                  <Plus /> Add subtopic
                </Link>
              </Button>
            }
          >
            {children.length === 0 ? (
              <p className="text-sm text-muted-foreground">No subtopics. That&apos;s fine: most topics don&apos;t need them.</p>
            ) : (
              <ul className="-my-1 divide-y">
                {children.map((c) => (
                  <li key={c.id}>
                    <Link href={`/admin/topics/${c.id}`} className="flex items-center gap-2 py-2 hover:text-primary">
                      <CornerDownRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                      <span className="min-w-0 flex-1 truncate">{c.title}</span>
                      {!c.isPublished && <Badge variant="warning">Draft</Badge>}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        )}

        <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-2">
          <Panel title="PDF notes" description="Signed-in students can view and download these.">
            {files.length > 0 && (
              <ul className="mb-5 divide-y rounded-lg border">
                {files.map((f) => (
                  <li key={f.id} className="flex items-center gap-3 px-3 py-2.5">
                    <FileText className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                    <span className="min-w-0 flex-1 truncate text-sm font-medium">{f.title}</span>
                    <InlineAction
                      action={deleteTopicFile}
                      fields={{ id: f.id }}
                      size="icon-sm"
                      confirm={`Remove "${f.title}"?`}
                      className="text-danger-soft-foreground"
                      title="Remove PDF"
                    >
                      <Trash2 />
                      <span className="sr-only">Remove PDF</span>
                    </InlineAction>
                  </li>
                ))}
              </ul>
            )}
            <PdfUpload topicId={topic.id} />
          </Panel>

          <Panel title="Danger zone">
            <p className="mb-3 text-sm text-muted-foreground">
              Deleting removes the topic, its PDFs and its questions. Topics whose questions are used in tests can&apos;t be
              deleted; unpublish them instead.
            </p>
            <InlineAction
              action={deleteTopic}
              fields={{ id: topic.id }}
              variant="danger"
              confirm={`Delete "${topic.title}" permanently?`}
            >
              <Trash2 /> Delete topic
            </InlineAction>
          </Panel>
        </div>
      </div>
    </>
  );
}
