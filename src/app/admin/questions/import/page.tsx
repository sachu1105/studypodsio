import { ImportWizard } from "@/components/admin/import-wizard";
import { PageHeader } from "@/components/admin/page-header";
import { IMPORT_TEMPLATE_CSV } from "@/lib/admin/import";

export const metadata = { title: "CSV import" };

export default function ImportPage() {
  return (
    <>
      <PageHeader
        title="Bulk import questions"
        description="For spreadsheets: upload CSV (or the old flat JSON). For a syllabus, full papers and descriptive questions, use Add content."
        back={{ href: "/admin/questions", label: "Questions" }}
      />
      <ImportWizard templateCsv={IMPORT_TEMPLATE_CSV} />
    </>
  );
}
