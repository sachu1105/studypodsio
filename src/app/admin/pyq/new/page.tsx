import { NarrowPage, PageHeader, Panel } from "@/components/admin/page-header";
import { PaperForm } from "@/components/admin/paper-form";
import { bundleOptions, examOptions } from "@/lib/admin/queries";

export const metadata = { title: "New paper" };

export default async function NewPaperPage() {
  const [exams, bundles] = await Promise.all([examOptions(), bundleOptions()]);
  return (
    <NarrowPage>
      <PageHeader
        title="New previous-year paper"
        description="Create the paper, then add its questions one by one or import the whole paper as JSON."
        back={{ href: "/admin/pyq", label: "Previous papers" }}
      />
      <Panel>
        <PaperForm exams={exams} bundles={bundles} />
      </Panel>
    </NarrowPage>
  );
}
