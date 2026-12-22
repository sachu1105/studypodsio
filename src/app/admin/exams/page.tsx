import Link from "next/link";
import { redirect } from "next/navigation";
import { asc, count, eq } from "drizzle-orm";
import { ChevronRight } from "lucide-react";
import { ActionForm, CheckboxField, SubmitButton, TextAreaField, TextField } from "@/components/admin/form";
import { PageHeader, Panel } from "@/components/admin/page-header";
import { Badge } from "@/components/ui/badge";
import { getDb, schema as s } from "@/db";
import { saveExam } from "@/lib/actions/admin/content";

export const metadata = { title: "Exams" };

export default async function AdminExamsPage({ searchParams }: { searchParams: Promise<{ all?: string }> }) {
  const { all } = await searchParams;
  const db = getDb();
  const exams = await db
    .select({ id: s.exams.id, name: s.exams.name, slug: s.exams.slug, isActive: s.exams.isActive, subjects: count(s.subjects.id) })
    .from(s.exams)
    .leftJoin(s.subjects, eq(s.subjects.examId, s.exams.id))
    .groupBy(s.exams.id)
    .orderBy(asc(s.exams.name));
  // With one exam, "Syllabus" goes straight to it.
  if (exams.length === 1 && !all) redirect(`/admin/exams/${exams[0].id}`);

  return (
    <>
      <PageHeader title="Exams" description="Each exam has its own syllabus, tests and papers." />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[1.3fr_1fr]">
        <Panel title="Exams">
          {exams.length === 0 ? (
            <p className="text-sm text-muted-foreground">No exams yet. Create one to get started.</p>
          ) : (
            <ul className="-my-2 divide-y">
              {exams.map((e) => (
                <li key={e.id}>
                  <Link href={`/admin/exams/${e.id}`} className="flex items-center gap-3 py-3 hover:text-primary">
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium">{e.name}</span>
                      <span className="text-sm text-muted-foreground">
                        /exams/{e.slug} · {e.subjects} subjects
                      </span>
                    </span>
                    {!e.isActive && <Badge>Hidden</Badge>}
                    <ChevronRight className="size-4 text-muted-foreground" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="New exam">
          <ActionForm action={saveExam} className="space-y-4">
            <TextField name="name" label="Name" placeholder="Kerala High Court Assistant" required />
            <TextField name="slug" label="URL slug" placeholder="kerala-hc-assistant" hint="Lowercase, hyphens. Used in the URL." required />
            <TextAreaField name="description" label="Description" rows={3} />
            <CheckboxField name="isActive" label="Visible on the site" defaultChecked />
            <SubmitButton pendingText="Creating…">Create exam</SubmitButton>
          </ActionForm>
        </Panel>
      </div>
    </>
  );
}
