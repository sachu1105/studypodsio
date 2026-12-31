"use client";

import { Pencil, Plus } from "lucide-react";
import { useState } from "react";
import { ActionForm, CheckboxField, SelectField, SubmitButton, TextAreaField, TextField } from "@/components/admin/form";
import { BundleLookFields } from "@/components/admin/bundle-look-fields";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { saveBundle } from "@/lib/actions/admin/commerce";
import { readLook } from "@/lib/bundle-look";

type Bundle = {
  id: string;
  examId: string;
  title: string;
  description: string;
  priceInr: number;
  compareAtInr: number | null;
  isActive: boolean;
  look: unknown;
};

/** Create (no bundle) or edit a bundle in a dialog. */
export function BundleDialog({ bundle, exams }: { bundle?: Bundle; exams: { value: string; label: string }[] }) {
  const [open, setOpen] = useState(false);
  const editing = Boolean(bundle);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {editing ? (
          <Button variant="outline" size="sm">
            <Pencil /> Edit
          </Button>
        ) : (
          <Button size="sm">
            <Plus /> New bundle
          </Button>
        )}
      </DialogTrigger>
      <DialogContent>
        <div>
          <DialogTitle>{editing ? "Edit bundle" : "New bundle"}</DialogTitle>
          <DialogDescription className="mt-1 text-sm">
            {editing
              ? "Changes show on the site straight away. Students who already bought it keep access."
              : "Set the name and price first. You put tests and papers into it afterwards."}
          </DialogDescription>
        </div>
        <ActionForm action={saveBundle} className="space-y-4" resetOnSuccess={!editing} onSuccess={() => setOpen(false)}>
          {bundle ? (
            <>
              <input type="hidden" name="id" value={bundle.id} />
              <input type="hidden" name="examId" value={bundle.examId} />
            </>
          ) : exams.length > 1 ? (
            <SelectField name="examId" label="Exam" options={exams} />
          ) : (
            <input type="hidden" name="examId" value={exams[0]?.value ?? ""} />
          )}
          <TextField name="title" label="Name" placeholder="Previous Year Questions Pack" defaultValue={bundle?.title} />
          <TextField
            name="priceInr"
            label="Price (₹)"
            inputMode="numeric"
            placeholder="99"
            hint="One-time payment, in whole rupees."
            defaultValue={bundle?.priceInr}
          />
          <TextField
            name="compareAtInr"
            label="Original price (₹, optional)"
            inputMode="numeric"
            placeholder="229"
            hint="Shown struck through with a “Save X%” badge. Leave empty for no offer."
            defaultValue={bundle?.compareAtInr ?? ""}
          />
          <TextAreaField
            name="description"
            label="Description"
            rows={3}
            hint="Shown to students on the bundle page. Say what they get."
            defaultValue={bundle?.description}
          />
          <BundleLookFields look={readLook(bundle?.look)} />
          <CheckboxField
            name="isActive"
            label="On sale"
            hint="Untick to stop new sales. Existing buyers keep access."
            defaultChecked={bundle?.isActive ?? true}
          />
          <SubmitButton className="w-full sm:w-auto" pendingText={editing ? "Saving…" : "Creating…"}>
            {editing ? "Save changes" : "Create bundle"}
          </SubmitButton>
        </ActionForm>
      </DialogContent>
    </Dialog>
  );
}
