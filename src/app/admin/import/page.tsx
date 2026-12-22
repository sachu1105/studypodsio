import Link from "next/link";
import { ClipboardPaste } from "lucide-react";
import { JsonImporter } from "@/components/admin/json-importer";
import { PageHeader } from "@/components/admin/page-header";
import { Button } from "@/components/ui/button";
import { exportChoices } from "@/lib/import/export";
import { IMPORT_TYPES, type ImportType } from "@/lib/import/schemas";

export const metadata = { title: "Add content" };

export default async function ImportPage({ searchParams }: { searchParams: Promise<{ type?: string }> }) {
  const { type } = await searchParams;
  const choices = await exportChoices();
  const initialType = (IMPORT_TYPES as readonly string[]).includes(type ?? "") ? (type as ImportType) : undefined;
  return (
    <>
      <PageHeader
        title="Add content"
        description="Add a syllabus, quick-check questions, previous papers or writing questions from JSON. Nothing is saved until you press Import, and a file with any error saves nothing."
        actions={
          <Button asChild variant="outline" size="sm">
            <Link href="/admin/questions/paste">
              <ClipboardPaste /> Plain-text questions
            </Link>
          </Button>
        }
      />
      <JsonImporter choices={choices} initialType={initialType} />
    </>
  );
}
