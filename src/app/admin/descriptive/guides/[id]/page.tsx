import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { z } from "zod";
import { InlineAction } from "@/components/admin/form";
import { GuideEditor } from "@/components/admin/guide-editor";
import { PageHeader, Panel } from "@/components/admin/page-header";
import { Button } from "@/components/ui/button";
import { deleteGuide } from "@/lib/actions/admin/descriptive";
import { guideForEdit, writingTypeOptions } from "@/lib/admin/descriptive";
import { examHref } from "@/lib/site";

export const metadata = { title: "Edit guide" };

export default async function EditGuidePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const [guide, types] = await Promise.all([guideForEdit(id), writingTypeOptions()]);
  if (!guide) notFound();
  const slug = types.find((t) => t.value === guide.topicId)?.slug;

  return (
    <>
      <PageHeader
        title={guide.title}
        back={{ href: `/admin/descriptive${slug ? `?type=${slug}` : ""}`, label: "Descriptive test" }}
        actions={
          <>
            {guide.isPublished && slug && (
              <Button asChild variant="ghost" size="sm">
                <Link href={`${examHref()}/${slug}#guide-${guide.id}`} target="_blank">
                  <ExternalLink /> View
                </Link>
              </Button>
            )}
            <InlineAction action={deleteGuide} fields={{ id: guide.id }} variant="ghost" confirm="Delete this guide? This can't be undone.">
              Delete
            </InlineAction>
          </>
        }
      />
      <Panel>
        <GuideEditor
          guide={{
            id: guide.id,
            topicId: guide.topicId,
            title: guide.title,
            contentMd: guide.contentMd,
            sortOrder: guide.sortOrder,
            isPublished: guide.isPublished,
          }}
          types={types}
        />
      </Panel>
    </>
  );
}
