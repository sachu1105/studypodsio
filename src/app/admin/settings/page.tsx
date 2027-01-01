import { eq } from "drizzle-orm";
import { ActionForm, CheckboxField, SubmitButton, TextAreaField, TextField } from "@/components/admin/form";
import { PageHeader, Panel } from "@/components/admin/page-header";
import { getDb, schema as s } from "@/db";
import { saveSettings } from "@/lib/actions/admin/commerce";

export const metadata = { title: "Settings" };

export default async function AdminSettingsPage() {
  const [settings] = await getDb().select().from(s.siteSettings).where(eq(s.siteSettings.id, 1));
  return (
    <>
      <PageHeader title="Site settings" description="Shown on the home page and exam page." />
      <Panel className="max-w-2xl">
        <ActionForm action={saveSettings} className="space-y-5">
          <TextAreaField
            name="keyDatesMd"
            label="Key dates (Markdown)"
            rows={14}
            defaultValue={settings?.keyDatesMd ?? ""}
            hint="One per line, e.g. - **Last date to apply:** 26 December 2026. Write Awaited for dates not out yet. Lines above a line with only --- show on the home page; lines below it appear only under Full notification details."
            textareaClassName="font-mono text-sm"
          />
          <TextField
            name="announcement"
            label="Announcement banner"
            defaultValue={settings?.announcement ?? ""}
            maxLength={300}
            hint="One line at the top of every page; about 60 characters fit on a phone. Leave it empty, or mention the last date to apply, and it becomes a countdown from the key dates above (3 days left to apply) that goes away by itself after that day."
          />
          <CheckboxField name="announcementActive" label="Show the announcement" defaultChecked={settings?.announcementActive ?? false} />
          <SubmitButton pendingText="Saving…">Save settings</SubmitButton>
        </ActionForm>
      </Panel>
    </>
  );
}
