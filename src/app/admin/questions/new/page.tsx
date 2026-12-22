import Link from "next/link";
import { ClipboardPaste, FileJson } from "lucide-react";
import { and, eq, max } from "drizzle-orm";
import { z } from "zod";
import { PageHeader } from "@/components/admin/page-header";
import { QuestionEditor } from "@/components/admin/question-editor";
import { Button } from "@/components/ui/button";
import { getDb, schema as s } from "@/db";
import { objectivePaperOptions, topicChoices } from "@/lib/admin/queries";

export const metadata = { title: "New question" };

export default async function NewQuestionPage({ searchParams }: { searchParams: Promise<{ topic?: string; paper?: string }> }) {
  const { topic, paper } = await searchParams;
  const [topics, papers] = await Promise.all([topicChoices(), objectivePaperOptions()]);
  const defaultTopicId = z.uuid().safeParse(topic).success ? topic : undefined;
  const paperId = papers.some((p) => p.value === paper) ? paper : undefined;
  let nextNo: number | undefined;
  if (paperId) {
    const [{ m }] = await getDb()
      .select({ m: max(s.questions.pyqQuestionNo) })
      .from(s.questions)
      .where(and(eq(s.questions.pyqPaperId, paperId)));
    nextNo = (m ?? 0) + 1;
  }
  const back = defaultTopicId ? `/admin/questions?topic=${defaultTopicId}` : paperId ? `/admin/pyq/${paperId}` : "/admin/questions";
  return (
    <>
      <PageHeader
        title="New question"
        back={{ href: back, label: paperId ? "Paper" : "Questions" }}
        actions={
          <>
            <Button asChild variant="outline" size="sm">
              <Link href="/admin/questions/paste">
                <ClipboardPaste /> Paste many
              </Link>
            </Button>
            <Button asChild variant="ghost" size="sm">
              <Link href="/admin/import">
                <FileJson /> Import JSON
              </Link>
            </Button>
          </>
        }
      />
      <QuestionEditor
        topics={topics}
        papers={papers}
        defaultTopicId={defaultTopicId}
        defaultPaperId={paperId}
        defaultQuestionNo={nextNo}
        returnTo={back}
      />
    </>
  );
}
