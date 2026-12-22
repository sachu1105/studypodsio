"use client";

import { useState } from "react";
import { Plus, X } from "lucide-react";
import { ActionForm, CheckboxField, FormError, SelectField, SubmitButton, TextAreaField, TextField } from "@/components/admin/form";
import { Button } from "@/components/ui/button";
import { saveCaItem, saveCaQuestion } from "@/lib/actions/admin/current-affairs";
import { CA_CATEGORIES, CA_CATEGORY_LABELS } from "@/lib/ca/constants";

const categoryOptions = CA_CATEGORIES.map((c) => ({ value: c, label: CA_CATEGORY_LABELS[c] }));

export type CaItemDraft = {
  id?: string;
  title: string;
  summaryMd: string;
  category: string;
  eventDate: string;
  examTags: string[];
  sourceName: string;
  sourceUrl: string | null;
  /** Writing a story from an Inbox entry. */
  rawItemId?: string;
};

/** Up to three optional MCQs typed straight into the create form (fields mcq.<n>.<field>). */
function McqDrafts() {
  const [blocks, setBlocks] = useState<number[]>([]);
  const [next, setNext] = useState(0);
  return (
    <fieldset className="space-y-3">
      <legend className="text-sm font-medium">MCQs (optional)</legend>
      <p className="text-sm text-muted-foreground">Kept with the story for later use. Students don&apos;t see them for now (the weekly quiz is off).</p>
      {blocks.map((n, i) => (
        <div key={n} className="space-y-3 rounded-lg border bg-subtle p-3 sm:p-4">
          <div className="flex items-center justify-between">
            <p className="text-sm font-semibold">MCQ {i + 1}</p>
            <Button type="button" size="icon-sm" variant="ghost" onClick={() => setBlocks((b) => b.filter((x) => x !== n))}>
              <X />
              <span className="sr-only">Remove MCQ {i + 1}</span>
            </Button>
          </div>
          <TextAreaField name={`mcq.${n}.questionText`} label="Question" rows={2} />
          <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2">
            {(["A", "B", "C", "D"] as const).map((l) => (
              <TextField key={l} name={`mcq.${n}.option${l}`} label={`Option ${l}`} />
            ))}
          </div>
          <SelectField
            name={`mcq.${n}.correctOption`}
            label="Correct option"
            options={["a", "b", "c", "d"].map((o) => ({ value: o, label: o.toUpperCase() }))}
            placeholder="Choose"
            className="sm:max-w-48"
          />
          <TextAreaField name={`mcq.${n}.explanation`} label="Explanation" rows={2} />
        </div>
      ))}
      {blocks.length < 3 && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            setBlocks((b) => [...b, next]);
            setNext((x) => x + 1);
          }}
        >
          <Plus /> Add an MCQ
        </Button>
      )}
    </fieldset>
  );
}

/** Create (manual add or from the Inbox) or edit a current-affairs item. */
export function CaItemForm({
  item,
  sources,
  onDone,
}: {
  item: CaItemDraft;
  /** Source names to suggest (manual add). */
  sources?: string[];
  onDone?: () => void;
}) {
  const creating = !item.id;
  return (
    <ActionForm action={saveCaItem} onSuccess={onDone} className="space-y-4">
      {item.id && <input type="hidden" name="id" value={item.id} />}
      {item.rawItemId && <input type="hidden" name="rawItemId" value={item.rawItemId} />}
      <FormError />
      <TextField name="title" label="Title" defaultValue={item.title} maxLength={300} />
      <TextAreaField
        name="summaryMd"
        label="Summary"
        rows={5}
        defaultValue={item.summaryMd}
        hint="3–5 lines in your own words. Never paste the article. Markdown is allowed."
      />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2">
        <SelectField name="category" label="Category" options={categoryOptions} defaultValue={item.category} />
        <TextField name="eventDate" label="Date of the event" type="date" defaultValue={item.eventDate} />
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2">
        <TextField
          name="sourceName"
          label="Source name"
          defaultValue={item.sourceName}
          list={sources?.length ? "ca-source-names" : undefined}
          hint="Shown as “Source: …” on the item."
        />
        <TextField
          name="sourceUrl"
          label="Source link"
          type="url"
          inputMode="url"
          placeholder="https://"
          defaultValue={item.sourceUrl ?? ""}
          hint="Required before publishing."
        />
      </div>
      {sources?.length ? (
        <datalist id="ca-source-names">
          {sources.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
      ) : null}
      <TextField
        name="examTags"
        label="Exam tags"
        defaultValue={item.examTags.join(", ")}
        hint="Comma separated, e.g. kerala-hc-assistant"
      />
      {creating && <McqDrafts />}
      {creating && (
        <CheckboxField name="publishNow" label="Publish now" hint="Leave unchecked to save it as a draft." />
      )}
      <div className="flex flex-wrap gap-2">
        <SubmitButton pendingText="Saving…">{creating ? "Add item" : "Save changes"}</SubmitButton>
        {onDone && !creating && (
          <Button type="button" variant="ghost" onClick={onDone}>
            Cancel
          </Button>
        )}
      </div>
    </ActionForm>
  );
}

export type CaQuestionDraft = {
  id?: string;
  questionText: string;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  correctOption: string;
  explanation: string;
};

export const emptyQuestion: CaQuestionDraft = {
  questionText: "",
  optionA: "",
  optionB: "",
  optionC: "",
  optionD: "",
  correctOption: "",
  explanation: "",
};

export function CaQuestionForm({
  caItemId,
  question,
  onDone,
}: {
  caItemId: string;
  question: CaQuestionDraft;
  onDone: () => void;
}) {
  return (
    <ActionForm action={saveCaQuestion} onSuccess={onDone} className="space-y-3 rounded-lg border bg-subtle p-3 sm:p-4">
      <input type="hidden" name="caItemId" value={caItemId} />
      {question.id && <input type="hidden" name="id" value={question.id} />}
      <FormError />
      <TextAreaField name="questionText" label="Question" rows={2} defaultValue={question.questionText} />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2">
        {(["A", "B", "C", "D"] as const).map((l) => (
          <TextField key={l} name={`option${l}`} label={`Option ${l}`} defaultValue={question[`option${l}`]} />
        ))}
      </div>
      <SelectField
        name="correctOption"
        label="Correct option"
        options={["a", "b", "c", "d"].map((o) => ({ value: o, label: o.toUpperCase() }))}
        defaultValue={question.correctOption}
        placeholder="Choose"
        className="sm:max-w-48"
      />
      <TextAreaField name="explanation" label="Explanation" rows={2} defaultValue={question.explanation} />
      <div className="flex flex-wrap gap-2">
        <SubmitButton size="sm" pendingText="Saving…">
          {question.id ? "Save MCQ" : "Add MCQ"}
        </SubmitButton>
        <Button type="button" size="sm" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </ActionForm>
  );
}
