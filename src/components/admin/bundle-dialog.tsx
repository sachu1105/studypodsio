"use client";

import { Pencil, Plus } from "lucide-react";
import { useState } from "react";
import { ActionForm, SelectField, SubmitButton, TextAreaField, TextField } from "@/components/admin/form";
import { BundleLookFields } from "@/components/admin/bundle-look-fields";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import type { SellableItem } from "@/lib/admin/queries";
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

/** Create (no bundle) or edit a bundle: its price, what it unlocks, whether it is on sale, and how it looks. */
export function BundleDialog({
  bundle,
  exams,
  items,
  paymentsOn,
}: {
  bundle?: Bundle;
  exams: { value: string; label: string }[];
  items: SellableItem[];
  paymentsOn: boolean;
}) {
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
      <DialogContent className="flex max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] max-w-5xl flex-col gap-0 overflow-hidden p-0">
        <div className="border-b px-5 py-4 sm:px-7">
          <DialogTitle>{editing ? "Edit bundle" : "New bundle"}</DialogTitle>
          <DialogDescription className="mt-0.5 pr-8 text-sm">
            {editing ? "Students who already bought it keep access." : "Name it, price it and tick what it unlocks."}
          </DialogDescription>
        </div>
        <ActionForm action={saveBundle} className="flex min-h-0 flex-1 flex-col" onSuccess={() => setOpen(false)}>
          {bundle ? (
            <>
              <input type="hidden" name="id" value={bundle.id} />
              <input type="hidden" name="examId" value={bundle.examId} />
            </>
          ) : (
            exams.length === 1 && <input type="hidden" name="examId" value={exams[0].value} />
          )}
          <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] overflow-y-auto overscroll-contain [scrollbar-color:var(--border)_transparent] [scrollbar-width:thin] lg:grid-cols-[minmax(0,1fr)_22rem]">
            <div className="space-y-7 px-5 py-6 sm:px-7">
              <div className="space-y-4">
                {!bundle && exams.length > 1 && <SelectField name="examId" label="Exam" options={exams} />}
                <TextField name="title" label="Name" placeholder="Previous Year Questions Pack" defaultValue={bundle?.title} />
                <div className="grid grid-cols-2 items-start gap-4">
                  <TextField name="priceInr" label="Price (₹)" inputMode="numeric" placeholder="99" hint="Paid once." defaultValue={bundle?.priceInr} />
                  <TextField
                    name="compareAtInr"
                    label="Original price (₹)"
                    inputMode="numeric"
                    placeholder="None"
                    hint="Optional. Shown crossed out."
                    defaultValue={bundle?.compareAtInr ?? ""}
                  />
                </div>
                <TextAreaField
                  name="description"
                  label="Description"
                  rows={3}
                  placeholder="What students get, in a sentence or two."
                  defaultValue={bundle?.description}
                />
              </div>
              <Status onSale={bundle ? bundle.isActive : paymentsOn} paymentsOn={paymentsOn} />
              <Contents items={items} bundleId={bundle?.id} />
            </div>
            <div className="border-t bg-muted/40 px-5 py-6 sm:px-7 lg:border-t-0 lg:border-l lg:px-6">
              <BundleLookFields look={readLook(bundle?.look)} />
            </div>
          </div>
          <div className="flex justify-end gap-2 border-t px-5 py-3 sm:px-7">
            <DialogClose asChild>
              <Button type="button" variant="ghost">
                Cancel
              </Button>
            </DialogClose>
            <SubmitButton pendingText={editing ? "Saving…" : "Creating…"}>{editing ? "Save changes" : "Create bundle"}</SubmitButton>
          </div>
        </ActionForm>
      </DialogContent>
    </Dialog>
  );
}

/** Tick what the bundle unlocks. An item is in one bundle at a time, so ticking one from another bundle moves it. */
function Contents({ items, bundleId }: { items: SellableItem[]; bundleId?: string }) {
  return (
    <fieldset>
      <legend className="font-medium">What it unlocks</legend>
      <div className="mt-3 space-y-4">
        {(["Previous papers", "Current affairs"] as const).map((group) => {
          const list = items.filter((i) => i.group === group);
          if (!list.length) return null;
          return (
            <div key={group} role="group" aria-label={group}>
              <p className="text-sm text-muted-foreground">{group}</p>
              <div className="mt-1.5 divide-y overflow-hidden rounded-xl border bg-card">
                {list.map((i) => {
                  const elsewhere = i.bundle && i.bundle.id !== bundleId ? i.bundle : null;
                  return (
                    <label
                      key={i.key}
                      className="flex min-h-12 cursor-pointer items-center gap-3 px-3.5 py-2.5 hover:bg-muted/60 has-checked:bg-primary-soft has-checked:text-primary-soft-foreground has-focus-visible:ring-3 has-focus-visible:ring-ring/30 has-focus-visible:ring-inset"
                    >
                      <input
                        type="checkbox"
                        name="items"
                        value={i.key}
                        defaultChecked={Boolean(bundleId) && i.bundle?.id === bundleId}
                        className="size-5 shrink-0 accent-[var(--primary)]"
                      />
                      <span className="min-w-0 flex-1 text-sm">
                        <span className="block font-medium">{i.title}</span>
                        {elsewhere && (
                          <span className="block text-muted-foreground">
                            In {elsewhere.title}. Ticking moves it here
                            {elsewhere.buyers > 0 &&
                              `, and ${elsewhere.buyers} ${elsewhere.buyers === 1 ? "student" : "students"} who bought it there would lose it`}
                            .
                          </span>
                        )}
                      </span>
                      {!i.published && <Badge variant="outline">Draft</Badge>}
                    </label>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </fieldset>
  );
}

function Status({ onSale: initial, paymentsOn }: { onSale: boolean; paymentsOn: boolean }) {
  const [onSale, setOnSale] = useState(initial);
  return (
    <fieldset>
      <legend className="font-medium">Status</legend>
      <div className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-2 sm:grid-cols-2">
        {[
          { on: false, label: "Free for now", hint: "Everything inside is open to everyone." },
          { on: true, label: "On sale", hint: "Only students who buy it can open what's inside." },
        ].map((o) => (
          <label
            key={o.label}
            className="flex cursor-pointer items-start gap-3 rounded-xl border bg-card p-3.5 hover:bg-muted/60 has-checked:border-primary has-checked:bg-primary-soft has-checked:text-primary-soft-foreground has-focus-visible:ring-3 has-focus-visible:ring-ring/30"
          >
            <input
              type="radio"
              name="isActive"
              value={o.on ? "on" : "off"}
              defaultChecked={initial === o.on}
              onChange={() => setOnSale(o.on)}
              className="mt-0.5 size-4 shrink-0 accent-[var(--primary)]"
            />
            <span className="text-sm">
              <span className="block font-medium">{o.label}</span>
              <span className="block text-muted-foreground">{o.hint}</span>
            </span>
          </label>
        ))}
      </div>
      {onSale && !paymentsOn && (
        <p role="status" className="mt-2 rounded-xl bg-warning-soft p-3 text-sm text-warning-soft-foreground">
          Payments are off, so students would see this locked with no way to buy it. Keep it free until you turn payments on.
        </p>
      )}
    </fieldset>
  );
}
