"use client";

import * as React from "react";
import { ActionForm, CheckboxField, FormError, SelectField, SubmitButton, TextField } from "@/components/admin/form";
import { Button } from "@/components/ui/button";
import { runIngestNow, saveCaSource } from "@/lib/actions/admin/current-affairs";

export type SourceDraft = {
  id?: string;
  name: string;
  type: "rss" | "manual";
  url: string | null;
  attributionText: string;
  isGovernment: boolean;
};

export function CaSourceForm({ source, onDone }: { source: SourceDraft; onDone?: () => void }) {
  return (
    <ActionForm action={saveCaSource} onSuccess={onDone} resetOnSuccess={!source.id} className="space-y-4">
      {source.id && <input type="hidden" name="id" value={source.id} />}
      <FormError />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-[2fr_1fr]">
        <TextField name="name" label="Name" defaultValue={source.name} hint="Shown as “Source: …”, e.g. PIB" />
        <SelectField
          name="type"
          label="Type"
          defaultValue={source.type}
          options={[
            { value: "rss", label: "RSS feed" },
            { value: "manual", label: "Manual" },
          ]}
        />
      </div>
      <TextField name="url" label="Feed link" type="url" inputMode="url" placeholder="https://" defaultValue={source.url ?? ""} hint="RSS or Atom. Needed for RSS sources." />
      <TextField
        name="attributionText"
        label="Attribution"
        defaultValue={source.attributionText}
        hint="How we credit this source, e.g. “Summarised from Press Information Bureau releases.”"
      />
      <CheckboxField
        name="isGovernment"
        label="Government source"
        hint="Official releases (PIB, PRD Kerala). Other publishers are only ever summarised in our own words."
        defaultChecked={source.isGovernment}
      />
      <div className="flex flex-wrap gap-2">
        <SubmitButton pendingText="Saving…">{source.id ? "Save source" : "Add source"}</SubmitButton>
        {onDone && source.id && (
          <Button type="button" variant="ghost" onClick={onDone}>
            Cancel
          </Button>
        )}
      </div>
    </ActionForm>
  );
}

export function EditSource({ source, children }: { source: SourceDraft & { id: string }; children: React.ReactNode }) {
  const [open, setOpen] = React.useState(false);
  if (open) return <div className="mt-3"><CaSourceForm source={source} onDone={() => setOpen(false)} /></div>;
  return (
    <div className="flex flex-wrap items-center gap-1">
      {children}
      <Button size="sm" variant="ghost" onClick={() => setOpen(true)}>
        Edit
      </Button>
    </div>
  );
}

export function RunIngestButton() {
  return (
    <ActionForm action={runIngestNow}>
      <SubmitButton size="sm" variant="outline" pendingText="Running… (up to 2 minutes)">
        Run ingestion now
      </SubmitButton>
    </ActionForm>
  );
}
