import { z } from "zod";
import { DescriptiveQuestionEditor } from "@/components/admin/descriptive-question-editor";
import { PageHeader, Panel } from "@/components/admin/page-header";
import { descriptivePaperOptions, nextPaperQuestionNo, writingTypeOptions } from "@/lib/admin/descriptive";

export const metadata = { title: "New descriptive question" };

export default async function NewDescriptiveQuestionPage({ searchParams }: { searchParams: Promise<{ type?: string; paper?: string }> }) {
  const { type, paper } = await searchParams;
  const [types, papers] = await Promise.all([writingTypeOptions(), descriptivePaperOptions()]);
  const topicId = z.uuid().safeParse(type).success && types.some((t) => t.value === type) ? type! : "";
  const paperId = z.uuid().safeParse(paper).success && papers.some((p) => p.value === paper) ? paper! : "";
  const questionNo = paperId ? await nextPaperQuestionNo(paperId) : null;
  const slug = types.find((t) => t.value === topicId)?.slug;
  const back = paperId
    ? { href: `/admin/pyq/${paperId}`, label: "Paper" }
    : { href: `/admin/descriptive${slug ? `?type=${slug}` : ""}`, label: "Descriptive test" };

  return (
    <>
      <PageHeader title="New descriptive question" back={back} />
      {types.length === 0 ? (
        <p className="text-muted-foreground">Add a writing type first (a topic under the descriptive section).</p>
      ) : (
        <Panel>
          <DescriptiveQuestionEditor
            question={null}
            types={types}
            papers={papers}
            defaultTopicId={topicId}
            defaultPaperId={paperId}
            defaultQuestionNo={questionNo}
          />
        </Panel>
      )}
    </>
  );
}
