"use client";

import { Download, Upload } from "lucide-react";
import Link from "next/link";
import { useId, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { CopyButton } from "@/components/admin/copy-button";
import { textareaClass } from "@/components/admin/form";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { uploadYearEdition, type YearUploadResult } from "@/lib/actions/admin/year-edition";
import { yearHref } from "@/lib/ca/years";
import { cn } from "@/lib/utils";

/** Saves text as a file from the browser. */
export function DownloadJson({ name, value, label }: { name: string; value: unknown; label: string }) {
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={() => {
        const url = URL.createObjectURL(new Blob([JSON.stringify(value, null, 2)], { type: "application/json" }));
        const a = document.createElement("a");
        a.href = url;
        a.download = name;
        a.click();
        URL.revokeObjectURL(url);
      }}
    >
      <Download /> {label}
    </Button>
  );
}

/** Choose or paste the file, check it, see what would change, then save. */
export function YearUpload({ prompt, example, exampleName }: { prompt: string; example: unknown; exampleName: string }) {
  const [text, setText] = useState("");
  const [replace, setReplace] = useState(false);
  const [publish, setPublish] = useState(true);
  const [result, setResult] = useState<YearUploadResult | null>(null);
  const [pending, start] = useTransition();
  const file = useRef<HTMLInputElement>(null);
  const uid = useId();

  // Whatever was checked no longer matches once something changes.
  const change = (fn: () => void) => {
    fn();
    setResult(null);
  };
  const run = (save: boolean) =>
    start(async () => {
      try {
        const r = await uploadYearEdition({ text, replace, publish, save });
        setResult(r);
        if (r.ok && r.saved) {
          setText("");
          setReplace(false);
        }
      } catch {
        toast.error("That didn't go through. Check your connection and try again.");
      }
    });

  const checked = result?.ok && !result.saved ? result : null;
  const nothing = checked && !checked.isNew && !checked.changes.added.length && !checked.changes.updated.length && !checked.changes.removed.length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        <input
          ref={file}
          type="file"
          accept=".json,application/json,text/plain"
          className="sr-only"
          aria-label="Choose a JSON file"
          tabIndex={-1}
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (!f) return;
            if (f.size > 2_000_000) return void toast.error("That file is over 2 MB.");
            const t = await f.text();
            change(() => setText(t));
          }}
        />
        <Button type="button" onClick={() => file.current?.click()}>
          <Upload /> Choose JSON file
        </Button>
        <DownloadJson name={exampleName} value={example} label="Example file" />
        <CopyButton value={prompt} label="Copy prompt for Claude" />
      </div>

      <div>
        <Label htmlFor={`${uid}-t`}>Or paste the JSON</Label>
        <textarea
          id={`${uid}-t`}
          value={text}
          onChange={(e) => change(() => setText(e.target.value))}
          spellCheck={false}
          rows={10}
          className={cn(textareaClass, "mt-1.5 font-mono text-xs")}
        />
      </div>

      <div className="space-y-3 text-sm">
        <label className="flex gap-3">
          <input type="checkbox" checked={publish} onChange={(e) => change(() => setPublish(e.target.checked))} className="mt-0.5 size-4 accent-primary" />
          <span>
            <span className="block font-medium">Publish right away</span>
            <span className="text-muted-foreground">Untick to look at a new year first. A year that is already live stays live.</span>
          </span>
        </label>
        <label className="flex gap-3">
          <input type="checkbox" checked={replace} onChange={(e) => change(() => setReplace(e.target.checked))} className="mt-0.5 size-4 accent-primary" />
          <span>
            <span className="block font-medium">Replace the whole year</span>
            <span className="text-muted-foreground">Removes stories that are not in this file. Leave it off to add or update.</span>
          </span>
        </label>
      </div>

      <div aria-live="polite" className="space-y-4 empty:hidden">
        {result && !result.ok && (
          <div className="rounded-xl bg-danger-soft p-4 text-sm text-danger-soft-foreground">
            <p className="font-medium">Nothing was saved. Fix {result.errors.length === 1 ? "this" : "these"} and check again:</p>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              {result.errors.map((e) => (
                <li key={e} className="break-words">
                  {e}
                </li>
              ))}
            </ul>
          </div>
        )}
        {checked && (
          <div className="rounded-xl bg-muted p-4 text-sm">
            <p className="font-medium">
              {nothing
                ? `No story changes for ${checked.year}.`
                : `${checked.isNew ? `A new edition for ${checked.year}` : `Changes to ${checked.year}`}: ${checked.changes.added.length} new, ${checked.changes.updated.length} updated, ${checked.changes.same} unchanged${replace ? `, ${checked.changes.removed.length} removed` : ""}.`}
            </p>
            <Titles label="New" titles={checked.changes.added} />
            <Titles label="Updated" titles={checked.changes.updated} />
            <Titles label="Removed" titles={checked.changes.removed} danger />
          </div>
        )}
        {result?.ok && result.saved && (
          <div className="rounded-xl bg-success-soft p-4 text-sm text-success-soft-foreground">
            <p className="font-medium">
              Saved. The {result.year} edition now has {result.total} {result.total === 1 ? "story" : "stories"}.
            </p>
            {result.published ? (
              <Link href={yearHref(result.year)} className="mt-1 inline-block underline underline-offset-4">
                Open the page
              </Link>
            ) : (
              <p className="mt-1">It is hidden until you publish it in the list.</p>
            )}
          </div>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        {checked ? (
          <Button type="button" variant={checked.changes.removed.length ? "danger" : "primary"} disabled={pending} onClick={() => run(true)}>
            {pending
              ? "Saving…"
              : checked.changes.removed.length
                ? `Save and remove ${checked.changes.removed.length}`
                : `Save the ${checked.year} edition`}
          </Button>
        ) : (
          <Button type="button" disabled={pending || !text.trim()} onClick={() => run(false)}>
            {pending ? "Checking…" : "Check file"}
          </Button>
        )}
      </div>
    </div>
  );
}

function Titles({ label, titles, danger }: { label: string; titles: string[]; danger?: boolean }) {
  if (!titles.length) return null;
  return (
    <details className="mt-2" open={danger}>
      <summary className={cn("cursor-pointer", danger && "font-medium text-danger")}>
        {label} ({titles.length})
      </summary>
      <ul className="mt-1 list-disc space-y-0.5 pl-5 text-muted-foreground">
        {titles.map((t) => (
          <li key={t}>{t}</li>
        ))}
      </ul>
    </details>
  );
}
