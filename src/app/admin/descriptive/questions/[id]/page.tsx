import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { z } from "zod";
import { InlineAction } from "@/components/admin/form";
import { DescriptiveQuestionEditor } from "@/components/admin/descriptive-question-editor";
import { PageHeader, Panel } from "@/components/admin/page-header";
import { Button } from "@/components/ui/button";
import { deleteDescriptiveQuestion } from "@/lib/actions/admin/descriptive";
import { descriptivePaperOptions, descriptiveQuestionForEdit, writingTypeOptions } from "@/lib/admin/descriptive";

export const metadata = { title: "Edit descriptive question" };

export default async function EditDescriptiveQuestionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const [question, types, papers] = await Promise.all([descriptiveQuestionForEdit(id), writingTypeOptions(), descriptivePaperOptions()]);
  if (!question) notFound();
  const slug = types.find((t) => t.value === question.topicId)?.slug;
  const back = question.pyqPaperId
    ? { href: `/admin/pyq/${question.pyqPaperId}`, label: "Paper" }
    : { href: `/admin/descriptive${slug ? `?type=${slug}` : ""}`, label: "Descriptive test" };

  return (
    <>
      <PageHeader
        title="Edit descriptive question"
        back={back}
        actions={
          <>
            {question.isPublished && (
              <Button asChild variant="ghost" size="sm">
                <Link href={`/descriptive/write/${question.id}`} target="_blank">
                  <ExternalLink /> Try it
                </Link>
              </Button>
            )}
            <InlineAction
              action={deleteDescriptiveQuestion}
              fields={{ id: question.id }}
              variant="ghost"
              confirm="Delete this question? This can't be undone."
            >
              Delete
            </InlineAction>
          </>
        }
      />
      <Panel>
        <DescriptiveQuestionEditor question={question} types={types} papers={papers} />
      </Panel>
    </>
  );
}
