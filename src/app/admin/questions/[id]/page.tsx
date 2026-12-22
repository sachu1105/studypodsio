import { notFound } from "next/navigation";
import { count, eq } from "drizzle-orm";
import { Trash2 } from "lucide-react";
import { z } from "zod";
import { InlineAction } from "@/components/admin/form";
import { PageHeader, Panel } from "@/components/admin/page-header";
import { QuestionEditor } from "@/components/admin/question-editor";
import { getDb, schema as s } from "@/db";
import { deleteQuestion } from "@/lib/actions/admin/questions";
import { objectivePaperOptions, topicChoices } from "@/lib/admin/queries";

export const metadata = { title: "Edit question" };

export default async function EditQuestionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const db = getDb();
  const [question] = await db.select().from(s.questions).where(eq(s.questions.id, id));
  if (!question) notFound();
  const [topics, papers, inTests] = await Promise.all([
    topicChoices(),
    objectivePaperOptions(),
    db
      .select({ id: s.tests.id, title: s.tests.title })
      .from(s.testQuestions)
      .innerJoin(s.tests, eq(s.tests.id, s.testQuestions.testId))
      .where(eq(s.testQuestions.questionId, id)),
  ]);
  const [{ n: answered }] = await db.select({ n: count() }).from(s.attemptAnswers).where(eq(s.attemptAnswers.questionId, id));

  return (
    <>
      <PageHeader title="Edit question" back={{ href: "/admin/questions", label: "Questions" }} />
      <QuestionEditor question={question} topics={topics} papers={papers} />
      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2 xl:max-w-3xl">
        <div className="space-y-4">
          <Panel title="Used in">
            {inTests.length === 0 ? (
              <p className="text-sm text-muted-foreground">Not in any test.</p>
            ) : (
              <ul className="space-y-1 text-sm">
                {inTests.map((t) => (
                  <li key={t.id}>
                    {t.title}
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-2 text-sm text-muted-foreground">Answered {answered} times.</p>
          </Panel>
          {inTests.length === 0 && Number(answered) === 0 && (
            <InlineAction action={deleteQuestion} fields={{ id }} variant="danger" confirm="Delete this question permanently?">
              <Trash2 /> Delete question
            </InlineAction>
          )}
        </div>
      </div>
    </>
  );
}
