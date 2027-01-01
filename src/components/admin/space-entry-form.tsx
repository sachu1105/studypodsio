"use client";

import { useState } from "react";
import { ActionForm, CheckboxField, SelectField, SubmitButton, TextAreaField, TextField } from "@/components/admin/form";
import { saveSpaceEntry } from "@/lib/actions/admin/space";
import type { AdminEntry } from "@/lib/guides/space";
import { AREAS, KINDS, kinds, type Area } from "@/lib/guides/space/types";

const pair = "grid grid-cols-[minmax(0,1fr)] gap-5 sm:grid-cols-2";

export function SpaceEntryForm({ entry: e }: { entry?: AdminEntry }) {
  const [area, setArea] = useState<Area>(e?.area ?? "space");
  const missile = area === "missiles";
  return (
    <ActionForm action={saveSpaceEntry} className="space-y-5">
      {e && <input type="hidden" name="id" value={e.id} />}
      <div className={pair}>
        <TextField name="name" label="Name" maxLength={60} defaultValue={e?.name} required />
        <SelectField
          name="area"
          label="Tab"
          options={Object.entries(AREAS).map(([value, label]) => ({ value, label }))}
          defaultValue={area}
          onValueChange={(v) => setArea(v as Area)}
        />
        {missile ? (
          <SelectField
            key="kind"
            name="kind"
            label="Type"
            options={kinds.filter((k) => k !== "mission").map((k) => ({ value: k, label: KINDS[k] }))}
            defaultValue={e && e.kind !== "mission" ? e.kind : "ballistic"}
          />
        ) : (
          <input type="hidden" name="kind" value="mission" />
        )}
        <TextField name="year" label="Year" inputMode="numeric" maxLength={4} defaultValue={e?.year ?? ""} hint={missile ? "Needed for a programme or test. Others can leave it empty." : "Its place on the timeline."} />
        <TextField name="date" label="Date line" maxLength={80} defaultValue={e?.date} placeholder="19 April 1975" />
      </div>
      {!missile && <CheckboxField name="planned" label="Planned, not flown yet" defaultChecked={e?.planned} />}
      <TextAreaField name="purpose" label="Purpose" rows={2} maxLength={300} defaultValue={e?.purpose} />
      <TextField name="vehicle" label={missile ? "Fired from" : "Rocket"} maxLength={160} defaultValue={e?.vehicle} />
      <TextAreaField name="result" label={missile ? "Status" : "Result"} rows={3} maxLength={400} defaultValue={e?.result} />
      <TextField name="remember" label="One line to remember" maxLength={200} defaultValue={e?.remember} />
      {missile && (
        <div className={pair}>
          <TextField name="range" label="Range, as shown" maxLength={80} defaultValue={e?.range} placeholder="150 to 500 km" hint="Empty shows “No official figure”." />
          <TextField name="km" label="Longest range in km" inputMode="decimal" defaultValue={e?.km ?? ""} placeholder="500" hint="Used by the bar and the range filter." />
        </div>
      )}
      <TextField name="clue" label="Drill question" maxLength={240} defaultValue={e?.clue} hint="Describe it without its name. Empty leaves it out of the drill." />
      <TextField name="keys" label="Search words" maxLength={300} defaultValue={e?.keys} hint="Separate with commas." />
      <TextField name="asked" label="Asked in" defaultValue={e?.asked.join(", ")} placeholder="2022, 2024" hint="Years of past papers that asked about it." />
      <div className={pair}>
        <TextField name="sourceName" label="Source" maxLength={40} defaultValue={e?.sourceName} placeholder="ISRO" />
        <TextField name="sourceUrl" label="Source link" inputMode="url" maxLength={500} defaultValue={e?.sourceUrl} placeholder="https://www.isro.gov.in/…" />
      </div>
      {e && <CheckboxField name="isHidden" label="Hide from students" defaultChecked={e.hidden} />}
      <SubmitButton pendingText="Saving…">{e ? "Save card" : "Add card"}</SubmitButton>
    </ActionForm>
  );
}
