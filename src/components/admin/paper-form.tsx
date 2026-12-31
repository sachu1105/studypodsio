"use client";

import { useId, useState } from "react";
import { ActionForm, CheckboxField, FormError, SelectField, SubmitButton, TextField } from "@/components/admin/form";
import type { PyqPaper } from "@/db/schema";
import { savePaper } from "@/lib/actions/admin/pyq";

function Section({ title, first = false, children }: { title: string; first?: boolean; children: React.ReactNode }) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id} className={first ? "space-y-4" : "space-y-4 border-t pt-4"}>
      <h3 id={id} className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
        {title}
      </h3>
      {children}
    </div>
  );
}

/**
 * Sized by its own width (container queries), not the screen's: it sits in a
 * narrow side column on the paper page and full width on the new-paper page.
 */
export function PaperForm({
  paper,
  exams,
  bundles,
}: {
  paper?: PyqPaper;
  exams: { value: string; label: string }[];
  bundles: { value: string; label: string; onSale: boolean }[];
}) {
  const [bundleId, setBundleId] = useState(paper?.bundleId ?? "");
  const bundle = bundles.find((b) => b.value === bundleId);
  const [type, setType] = useState<string>(paper?.paperType ?? "objective");
  const objective = type === "objective";

  return (
    <ActionForm action={savePaper} className="@container space-y-5">
      {paper && <input type="hidden" name="id" value={paper.id} />}
      <FormError />

      <Section title="Paper" first>
        {exams.length > 1 ? (
          <SelectField name="examId" label="Exam" options={exams} defaultValue={paper?.examId} />
        ) : (
          <input type="hidden" name="examId" value={paper?.examId ?? exams[0]?.value ?? ""} />
        )}
        <TextField name="title" label="Title" defaultValue={paper?.title} placeholder="HC Assistant Objective Test 2024" />
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 @xs:grid-cols-2 @xl:grid-cols-3">
          <TextField name="year" label="Year" inputMode="numeric" defaultValue={paper?.year ?? ""} placeholder="2024" />
          <SelectField
            name="paperType"
            label="Type"
            defaultValue={paper?.paperType ?? "objective"}
            onValueChange={setType}
            options={[
              { value: "objective", label: "Objective" },
              { value: "descriptive", label: "Descriptive" },
            ]}
          />
          <TextField
            name="examDate"
            label="Exam date"
            type="date"
            defaultValue={paper?.examDate ?? ""}
            hint="Optional."
            className="@xs:col-span-2 @xl:col-span-1"
          />
        </div>
        <TextField
          name="sourceNote"
          label="Source"
          defaultValue={paper?.sourceNote}
          placeholder="Official question paper, High Court of Kerala"
          hint="Optional. Shown to students under the paper."
        />
      </Section>

      <Section title="Time and marks">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 @xs:grid-cols-2">
          <TextField name="durationMinutes" label="Time (minutes)" inputMode="numeric" defaultValue={paper?.durationMinutes ?? 75} />
          <TextField
            name="totalMarks"
            label="Total marks"
            inputMode="decimal"
            defaultValue={paper?.totalMarks ?? ""}
            placeholder="Auto"
            hint="Leave blank to add up the questions."
          />
          {objective ? (
            <>
              <TextField name="marksPerQuestion" label="Marks per right answer" inputMode="decimal" defaultValue={paper?.marksPerQuestion ?? 1} />
              <TextField
                name="negativeMark"
                label="Marks lost per wrong answer"
                inputMode="decimal"
                defaultValue={paper?.negativeMark ?? 0}
                hint="0 for no negative marking."
              />
            </>
          ) : (
            <>
              <input type="hidden" name="marksPerQuestion" value={paper?.marksPerQuestion ?? 1} />
              <input type="hidden" name="negativeMark" value={paper?.negativeMark ?? 0} />
            </>
          )}
        </div>
      </Section>

      <Section title="Who can see it">
        <SelectField
          name="bundleId"
          label="Bundle"
          options={bundles}
          emptyLabel="None (always free)"
          defaultValue={paper?.bundleId ?? ""}
          onValueChange={setBundleId}
          hint={
            !bundle
              ? "Free for any signed-in student. To sell it, put it in a bundle."
              : bundle.onSale
                ? "Paid: this bundle is on sale, so students need to buy it."
                : "Free for now. It becomes paid when you put this bundle on sale in Admin → Bundles."
          }
        />
        <CheckboxField
          name="isPublished"
          label="Published"
          hint="Listed on the Previous papers page. Its full test goes live once it has questions."
          defaultChecked={paper?.isPublished ?? false}
        />
      </Section>

      <SubmitButton pendingText="Saving…" className="w-full @sm:w-auto">
        {paper ? "Save paper" : "Create paper"}
      </SubmitButton>
    </ActionForm>
  );
}
