"use client";

import { useRef, useState } from "react";
import { ArrowUp, Plus, X } from "lucide-react";
import { ActionForm, SubmitButton, TextAreaField, textareaClass, useFieldError } from "@/components/admin/form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { saveKeyDates } from "@/lib/actions/admin/site-settings";
import { parseKeyDates, splitKeyDates, writeKeyDates } from "@/lib/key-dates";
import { cn } from "@/lib/utils";

type Row = { key: number; label: string; value: string };
type Lists = { summary: Row[]; details: Row[] };

/** Null when some line isn't "- **Label:** value": then only the text can be edited, so nothing is lost. */
function toLists(md: string): Lists | null {
  const { summary, details } = splitKeyDates(md);
  const [top, more] = [summary, details].map((part) => (part.trim() ? parseKeyDates(part) : []));
  if (!top || !more) return null;
  let key = 0;
  const rows = (items: typeof top) => items.map(({ label, value }) => ({ key: key++, label, value }));
  return { summary: rows(top), details: rows(more) };
}

/** The key dates as rows of name and value. The stored text stays Markdown, which can also be edited as it is. */
export function KeyDatesEditor({ md }: { md: string }) {
  const [lists, setLists] = useState<Lists | null>(() => toLists(md));
  const [text, setText] = useState(md);
  const nextKey = useRef(1000);
  const value = lists ? writeKeyDates(lists.summary, lists.details) : text;
  const asList = lists ? null : toLists(text);

  const edit = (list: keyof Lists, change: (rows: Row[]) => Row[]) => setLists((all) => all && { ...all, [list]: change(all[list]) });
  const add = (list: keyof Lists) => edit(list, (rows) => [...rows, { key: nextKey.current++, label: "", value: "" }]);

  return (
    <ActionForm action={saveKeyDates} className="space-y-6">
      {lists ? (
        <>
          <input type="hidden" name="keyDatesMd" value={value} />
          <Rows title="On the home page" note="The short timeline. Write Awaited for a date that isn't out yet." rows={lists.summary} onChange={(c) => edit("summary", c)} onAdd={() => add("summary")} />
          <Rows title="In full notification details" note="Opens from a button under the timeline. For a link, write [Portal](https://…)." rows={lists.details} onChange={(c) => edit("details", c)} onAdd={() => add("details")} />
          <FormProblem />
        </>
      ) : (
        <TextAreaField
          name="keyDatesMd"
          label="Key dates as text"
          rows={18}
          value={text}
          onChange={(e) => setText(e.target.value)}
          hint="One per line, like - **Last date to apply:** 4 January 2027. Lines under a line with only --- show in full notification details."
          textareaClassName="font-mono text-sm"
        />
      )}
      <div className="flex flex-wrap items-center gap-2">
        <SubmitButton pendingText="Saving…">Save key dates</SubmitButton>
        {lists ? (
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              setText(value);
              setLists(null);
            }}
          >
            Edit as text
          </Button>
        ) : (
          <Button type="button" variant="ghost" disabled={!asList} title={asList ? undefined : "Every line must look like - **Name:** value"} onClick={() => setLists(asList)}>
            Edit as a list
          </Button>
        )}
      </div>
    </ActionForm>
  );
}

function Rows({ title, note, rows, onChange, onAdd }: { title: string; note: string; rows: Row[]; onChange: (change: (rows: Row[]) => Row[]) => void; onAdd: () => void }) {
  const set = (key: number, change: Partial<Row>) => onChange((all) => all.map((r) => (r.key === key ? { ...r, ...change } : r)));
  return (
    <fieldset>
      <legend className="text-sm font-medium">{title}</legend>
      <p className="mt-0.5 text-sm text-muted-foreground">{note}</p>
      {rows.length > 0 && (
        <ul className="mt-3 space-y-4 sm:space-y-2">
          {rows.map((r, i) => (
            <li key={r.key} className="flex items-start gap-1">
              <div className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)] gap-2 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
                <Input aria-label={`Name ${i + 1}`} placeholder="Exam date" className="font-medium sm:text-sm" value={r.label} onChange={(e) => set(r.key, { label: e.target.value })} />
                {/* Grows with long values such as the qualification. */}
                <textarea
                  aria-label={`Value ${i + 1}`}
                  placeholder="Awaited"
                  rows={1}
                  className={cn(textareaClass, "field-sizing-content min-h-11 resize-none sm:text-sm sm:leading-[1.375rem]")}
                  value={r.value}
                  onChange={(e) => set(r.key, { value: e.target.value.replace(/\s*\n\s*/g, " ") })}
                />
              </div>
              <div className="flex shrink-0 items-center max-sm:flex-col max-sm:gap-4 sm:h-11">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  className="text-muted-foreground"
                  disabled={i === 0}
                  aria-label={`Move ${r.label || "row"} up`}
                  onClick={() => onChange((all) => all.map((x, n) => (n === i - 1 ? all[i] : n === i ? all[i - 1] : x)))}
                >
                  <ArrowUp />
                </Button>
                <Button type="button" variant="ghost" size="icon-sm" className="text-muted-foreground" aria-label={`Remove ${r.label || "row"}`} onClick={() => onChange((all) => all.filter((x) => x.key !== r.key))}>
                  <X />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <Button type="button" variant="outline" size="sm" className="mt-3" onClick={onAdd}>
        <Plus /> Add a line
      </Button>
    </fieldset>
  );
}

function FormProblem() {
  const error = useFieldError("keyDatesMd");
  return error ? (
    <p role="alert" className="text-sm text-danger-soft-foreground">
      {error}
    </p>
  ) : null;
}
