import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { ActionForm, SubmitButton, TextAreaField, TextField } from "@/components/admin/form";
import { NarrowPage, PageHeader, Panel } from "@/components/admin/page-header";
import { Button } from "@/components/ui/button";
import { saveArticle } from "@/lib/actions/admin/constitution";
import { requireAdmin } from "@/lib/auth";
import { builtInArticle, readArticleEdits } from "@/lib/constitution";
import { articleHref } from "@/lib/constitution/href";
import { tipFor } from "@/lib/constitution/memory";

type Props = { params: Promise<{ id: string }> };
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: `Article ${(await params).id}` };
}

export default async function AdminArticlePage({ params }: Props) {
  await requireAdmin();
  const { id } = await params;
  const a = builtInArticle(id);
  if (!a) notFound();
  const edit = (await readArticleEdits())[id];
  const official = a.body.map(([level, text]) => "  ".repeat(level) + text).join("\n");
  return (
    <NarrowPage>
      <PageHeader
        title={`Article ${a.id}: ${a.title}`}
        description="An empty field shows the built-in version, which is in grey."
        back={{ href: "/admin/constitution", label: "Constitution" }}
        actions={
          <Button asChild variant="outline" size="sm">
            <Link href={articleHref(a.id)} target="_blank">
              <ExternalLink /> View page
            </Link>
          </Button>
        }
      />
      <Panel>
        <ActionForm key={id} action={saveArticle} className="space-y-5">
          <input type="hidden" name="articleId" value={a.id} />
          <TextAreaField name="gist" label="In simple words" rows={3} maxLength={600} placeholder={a.gist} defaultValue={edit?.gist} />
          <TextField name="tip" label="How to remember the number" maxLength={300} placeholder={tipFor(a.id) ?? "None yet"} defaultValue={edit?.tip} />
          <TextField name="keys" label="More search words" maxLength={500} placeholder={a.keys} hint="Separate with commas. Added to the ones already there." defaultValue={edit?.keys} />
          <TextAreaField name="note" label="Extra note" rows={3} maxLength={1000} placeholder={a.note ?? "For example, an important judgment"} defaultValue={edit?.note} />
          <TextAreaField
            name="bodyText"
            label="Text of the Article"
            rows={12}
            placeholder={official}
            hint="Only when an amendment changes the wording. Paste the whole new text from the official gazette, one clause per line, with two spaces before a sub-clause."
            defaultValue={edit?.bodyText}
          />
          <SubmitButton pendingText="Saving…">Save Article</SubmitButton>
        </ActionForm>
      </Panel>
    </NarrowPage>
  );
}
