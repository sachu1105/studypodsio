import { ArticlePicker } from "@/components/admin/article-picker";
import { NarrowPage, PageHeader } from "@/components/admin/page-header";
import { requireAdmin } from "@/lib/auth";
import { allArticleNames, readArticleEdits } from "@/lib/constitution";

export const metadata = { title: "Constitution" };
export const dynamic = "force-dynamic";

export default async function AdminConstitutionPage() {
  await requireAdmin();
  const edits = await readArticleEdits();
  return (
    <NarrowPage>
      <PageHeader title="Constitution" description="Every Article is already on the site. Change one here when you want better words or the law changes." />
      <ArticlePicker rows={allArticleNames.map((a) => ({ ...a, edited: a.id in edits }))} />
    </NarrowPage>
  );
}
