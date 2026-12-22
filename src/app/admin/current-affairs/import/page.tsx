import { JsonImporter } from "@/components/admin/json-importer";
import { exportChoices } from "@/lib/import/export";

export const metadata = { title: "Import current affairs" };

/** Daily upload: a JSON file of news items (and optional MCQs), checked before anything is saved. */
export default async function ImportCurrentAffairsPage() {
  const choices = await exportChoices();
  return (
    <div className="max-w-5xl">
      <JsonImporter choices={choices} lockedType="current_affairs" />
    </div>
  );
}
