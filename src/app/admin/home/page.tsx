import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { ActionForm, SubmitButton, TextField } from "@/components/admin/form";
import { PageHeader, Panel } from "@/components/admin/page-header";
import { Button } from "@/components/ui/button";
import { requireAdmin } from "@/lib/auth";
import { saveHomeCopy } from "@/lib/actions/admin/home-copy";
import { HOME_COPY_FIELDS, homeCopyFields } from "@/lib/home-copy";
import { getHomeCopy } from "@/lib/looks";

export const metadata = { title: "Home page" };
export const dynamic = "force-dynamic";

export default async function AdminHomeCopyPage() {
  await requireAdmin();
  const copy = await getHomeCopy();
  return (
    <>
      <PageHeader
        title="Home page"
        description="Change the headlines. Leave a field empty to show the original text, which is in grey."
        actions={
          <Button asChild variant="outline" size="sm">
            <Link href="/" target="_blank">
              <ExternalLink /> View page
            </Link>
          </Button>
        }
      />
      <Panel className="max-w-2xl">
        <ActionForm action={saveHomeCopy} className="space-y-5">
          {homeCopyFields.map((f) => (
            <TextField key={f} name={f} label={HOME_COPY_FIELDS[f].label} maxLength={HOME_COPY_FIELDS[f].max} placeholder={HOME_COPY_FIELDS[f].original} defaultValue={copy[f]} />
          ))}
          <SubmitButton pendingText="Saving…">Save home page</SubmitButton>
        </ActionForm>
      </Panel>
    </>
  );
}
