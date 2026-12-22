import { PageHeader } from "@/components/admin/page-header";
import { PasteImporter } from "@/components/admin/paste-importer";
import { topicChoices } from "@/lib/admin/queries";

export const metadata = { title: "Paste questions" };

export default async function PasteQuestionsPage() {
  const topics = await topicChoices();
  return (
    <>
      <PageHeader
        title="Paste questions"
        description="Paste questions as plain text, check them, then import. No AI involved: the format below is all it needs."
        back={{ href: "/admin/questions", label: "Questions" }}
      />
      <PasteImporter topics={topics} />
    </>
  );
}
