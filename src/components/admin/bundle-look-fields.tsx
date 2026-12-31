"use client";

import { useState } from "react";
import { SelectField, TextField, useFieldError } from "@/components/admin/form";
import { LookIcon } from "@/components/bundles/look-icon";
import { LOOK_ACCENT, LOOK_BG, lookStyle, MESH_CHIP, PremiumMesh } from "@/components/bundles/premium-backdrop";
import { LOOK_ANIMATIONS, LOOK_COLORS, LOOK_ICONS, type BundleLook, type LookColor } from "@/lib/bundle-look";
import { cn } from "@/lib/utils";

const options = (o: Record<string, string>) => Object.entries(o).map(([value, label]) => ({ value, label }));

/** Label, offer, icon, colour and animation of a pack, with a live preview. Display only. */
export function BundleLookFields({ look: initial }: { look: BundleLook }) {
  const [look, setLook] = useState(initial);
  const set = (change: Partial<BundleLook>) => setLook((l) => ({ ...l, ...change }));
  const colorError = useFieldError("look.color");
  return (
    <fieldset className="space-y-4 rounded-xl border p-4">
      <legend className="px-1 text-sm font-medium">How it looks</legend>
      <div className={cn("relative isolate overflow-hidden rounded-2xl p-4 text-white", LOOK_BG)} style={lookStyle(look.color)} aria-label="Preview" role="group">
        <PremiumMesh color={look.color} animation={look.animation} />
        <div className="flex flex-wrap gap-2">
          <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium", MESH_CHIP)}>
            <LookIcon name={look.icon} className={cn("size-3.5", LOOK_ACCENT)} /> {look.label || "Full access pack"}
          </span>
          {look.offer && <span className={cn("rounded-full px-2.5 py-1 text-xs font-medium", MESH_CHIP)}>{look.offer}</span>}
        </div>
        <p className="mt-8 text-xl font-semibold">{look.headline || "Practise smarter. Score higher."}</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField name="look.label" label="Label" maxLength={30} placeholder="Full access pack" value={look.label} onChange={(e) => set({ label: e.target.value })} />
        <TextField name="look.offer" label="Offer text" maxLength={40} placeholder="Onam offer" value={look.offer} onChange={(e) => set({ offer: e.target.value })} />
      </div>
      <TextField name="look.headline" label="Headline" maxLength={60} placeholder="Practise smarter. Score higher." value={look.headline} onChange={(e) => set({ headline: e.target.value })} />
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField name="look.icon" label="Icon" options={options(LOOK_ICONS)} defaultValue={look.icon} onValueChange={(v) => set({ icon: v as BundleLook["icon"] })} />
        <SelectField name="look.animation" label="Animation" options={options(LOOK_ANIMATIONS)} defaultValue={look.animation} onValueChange={(v) => set({ animation: v as BundleLook["animation"] })} />
      </div>
      <div role="radiogroup" aria-label="Colour">
        <p className="text-sm font-medium">Colour</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {(Object.keys(LOOK_COLORS) as LookColor[]).map((c) => (
            <label key={c} className="inline-flex cursor-pointer items-center gap-2 rounded-full border py-1 pr-3 pl-1 text-sm has-checked:border-primary has-checked:bg-primary-soft has-checked:text-primary-soft-foreground has-focus-visible:ring-3 has-focus-visible:ring-ring/30">
              <input type="radio" name="look.color" value={c} checked={look.color === c} onChange={() => set({ color: c })} className="sr-only" />
              <span aria-hidden="true" className="size-6 rounded-full" style={{ background: `linear-gradient(210deg, ${LOOK_COLORS[c].from}, ${LOOK_COLORS[c].deep})` }} />
              {LOOK_COLORS[c].label}
            </label>
          ))}
        </div>
        {colorError && <p role="alert" className="mt-1 text-sm text-danger-soft-foreground">{colorError}</p>}
      </div>
    </fieldset>
  );
}
