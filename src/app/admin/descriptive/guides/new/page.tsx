import { z } from "zod";
import { GuideEditor } from "@/components/admin/guide-editor";
import { PageHeader, Panel } from "@/components/admin/page-header";
import { writingTypeOptions } from "@/lib/admin/descriptive";

export const metadata = { title: "New guide" };

export default async function NewGuidePage({ searchParams }: { searchParams: Promise<{ type?: string }> }) {
  const { type } = await searchParams;
  const types = await writingTypeOptions();
  const topicId = z.uuid().safeParse(type).success && types.some((t) => t.value === type) ? type! : (types[0]?.value ?? "");
  const slug = types.find((t) => t.value === topicId)?.slug;
  return (
    <>
      <PageHeader title="New guide" back={{ href: `/admin/descriptive${slug ? `?type=${slug}` : ""}`, label: "Descriptive test" }} />
      {types.length === 0 ? (
        <p className="text-muted-foreground">Add a writing type first.</p>
      ) : (
        <Panel>
          <GuideEditor guide={null} types={types} defaultTopicId={topicId} />
        </Panel>
      )}
    </>
  );
}
