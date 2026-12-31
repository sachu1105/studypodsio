import { eq } from "drizzle-orm";
import { z } from "zod";
import { PageHeader, Panel } from "@/components/admin/page-header";
import { TopicEditor } from "@/components/admin/topic-editor";
import { getDb, schema as s } from "@/db";
import { parentTopicOptions, sitePageOptions, subjectOptions } from "@/lib/admin/queries";

export const metadata = { title: "New topic" };

export default async function NewTopicPage({ searchParams }: { searchParams: Promise<{ subject?: string; parent?: string }> }) {
  const { subject, parent } = await searchParams;
  const [subjects, parents, pages] = await Promise.all([subjectOptions(), parentTopicOptions(), sitePageOptions()]);
  const parentTopic = z.uuid().safeParse(parent).success ? parents.find((p) => p.value === parent) : undefined;
  const subjectId = parentTopic?.subjectId ?? (z.uuid().safeParse(subject).success ? subject! : (subjects[0]?.value ?? ""));
  const [sub] = subjectId ? await getDb().select({ examId: s.subjects.examId }).from(s.subjects).where(eq(s.subjects.id, subjectId)) : [];
  const back = parentTopic
    ? { href: `/admin/topics/${parentTopic.value}`, label: parentTopic.label }
    : { href: sub ? `/admin/exams/${sub.examId}` : "/admin/exams", label: "Syllabus" };

  return (
    <>
      <PageHeader title={parentTopic ? `New subtopic of ${parentTopic.label}` : "New topic"} back={back} />
      {subjects.length === 0 ? (
        <p className="text-muted-foreground">Create an exam and a subject first.</p>
      ) : (
        <Panel>
          <TopicEditor
            topic={{ subjectId, parentId: parentTopic?.value ?? null, title: "", slug: "", contentMd: "## First section\n\nStart writing…", isPublished: false, links: [] }}
            pages={pages}
            subjects={subjects}
            parents={parents}
          />
        </Panel>
      )}
    </>
  );
}
