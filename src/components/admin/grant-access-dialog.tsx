"use client";

import * as React from "react";
import { UserPlus } from "lucide-react";
import { ActionForm, SelectField, SubmitButton, TextField } from "@/components/admin/form";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { grantBundle } from "@/lib/actions/admin/commerce";

type Options = React.ComponentProps<typeof SelectField>["options"];

/** Manual grants for support cases, in a dialog so the purchases table can use the full width. */
export function GrantAccessDialog({ bundles }: { bundles: Options }) {
  const [open, setOpen] = React.useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <UserPlus /> Grant access
        </Button>
      </DialogTrigger>
      <DialogContent>
        <div>
          <DialogTitle>Grant access</DialogTitle>
          <DialogDescription className="mt-1 text-sm">
            For support cases, e.g. a payment that went through but didn&apos;t unlock.
          </DialogDescription>
        </div>
        {bundles.length === 0 ? (
          <p className="text-sm text-muted-foreground">Create a bundle first.</p>
        ) : (
          <ActionForm action={grantBundle} className="space-y-4" resetOnSuccess onSuccess={() => setOpen(false)}>
            <TextField name="email" label="Student email" type="email" />
            <SelectField name="bundleId" label="Bundle" options={bundles} />
            <TextField name="note" label="Note (optional)" placeholder="Razorpay payment id, reason…" />
            <SubmitButton>Grant access</SubmitButton>
          </ActionForm>
        )}
      </DialogContent>
    </Dialog>
  );
}
