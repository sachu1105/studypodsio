"use client";

import { AlertTriangle, CheckCircle2, Download, LoaderCircle, Upload, XCircle } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { textareaClass } from "@/components/admin/form";
import { Select } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { commitImport, previewImport } from "@/lib/actions/admin/questions";
import type { ImportFormat, ImportPreview } from "@/lib/admin/import";
import { cn } from "@/lib/utils";

export function ImportWizard({ templateCsv }: { templateCsv: string }) {
  const [text, setText] = useState("");
  const [format, setFormat] = useState<ImportFormat>("csv");
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [busy, setBusy] = useState<"preview" | "import" | null>(null);
  const [verifyNonAi, setVerifyNonAi] = useState(true);
  const [publish, setPublish] = useState(true);
  const [show, setShow] = useState<"all" | "problems">("all");
  const [done, setDone] = useState<{ inserted: number; skipped: number } | null>(null);

  async function onFile(file: File) {
    if (file.size > 3_000_000) return toast.error("File is too large (max 3 MB).");
    setFormat(file.name.toLowerCase().endsWith(".json") ? "json" : "csv");
    setText(await file.text());
    setPreview(null);
    setDone(null);
  }

  async function runPreview() {
    setBusy("preview");
    setDone(null);
    try {
      const res = await previewImport({ text, format });
      setPreview(res);
      if (res.fatal) toast.error(res.fatal);
    } finally {
      setBusy(null);
    }
  }

  async function runImport() {
    setBusy("import");
    try {
      const res = await commitImport({ text, format, verifyNonAi, publish });
      if (!res.ok) return void toast.error(res.error);
      setDone(res);
      setPreview(null);
      setText("");
      toast.success(`Imported ${res.inserted} questions.`);
    } finally {
      setBusy(null);
    }
  }

  function downloadTemplate() {
    const blob = new Blob([templateCsv], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "studypods-questions-template.csv";
    a.click();
    URL.revokeObjectURL(a.href);
  }

  const rows = preview?.rows.filter((r) => show === "all" || r.errors.length || r.warnings.length) ?? [];

  return (
    <div className="space-y-6">
      {done && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-success/30 bg-success-soft p-4 text-success-soft-foreground">
          <CheckCircle2 className="size-5" aria-hidden="true" />
          <span className="flex-1">
            Imported <strong>{done.inserted}</strong> questions{done.skipped ? `, skipped ${done.skipped}` : ""}.
          </span>
          <Button asChild size="sm" variant="outline">
            <Link href="/admin/questions?verified=no">Review unverified</Link>
          </Button>
        </div>
      )}

      <div className="rounded-xl border bg-card p-4 sm:p-5">
        <div className="mb-4 flex flex-wrap items-end gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="import-file">Upload a file</Label>
            <label
              htmlFor="import-file"
              className="flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-dashed px-3 text-sm hover:bg-muted"
            >
              <Upload className="size-4" aria-hidden="true" /> Choose .csv or .json
            </label>
            <input
              id="import-file"
              type="file"
              accept=".csv,.json,text/csv,application/json"
              className="sr-only"
              onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="import-format">Format</Label>
            <Select
              id="import-format"
              size="sm"
              className="w-28"
              value={format}
              onValueChange={(v) => {
                setFormat(v as ImportFormat);
                setPreview(null);
              }}
              options={[
                { value: "csv", label: "CSV" },
                { value: "json", label: "JSON" },
              ]}
            />
          </div>
          <Button type="button" variant="ghost" size="sm" className="h-10" onClick={downloadTemplate}>
            <Download /> CSV template
          </Button>
        </div>

        <Label htmlFor="import-text">…or paste here</Label>
        <textarea
          id="import-text"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setPreview(null);
          }}
          rows={10}
          spellCheck={false}
          placeholder={format === "csv" ? "topic_slug,question,a,b,c,d,correct,explanation,source,pyq_year" : '[{"topic_slug": "...", "question": "...", "a": "...", ...}]'}
          className={cn(textareaClass, "mt-1.5 font-mono text-sm")}
        />
        <p className="mt-2 text-sm text-muted-foreground">
          Columns: <code>topic_slug, question, a, b, c, d, correct, explanation, source, pyq_year</code>. correct is a–d;
          source is manual, ai or pyq (pyq needs pyq_year). UTF-8, so Malayalam works.
        </p>
        <Button type="button" className="mt-4" onClick={runPreview} disabled={!text.trim() || busy !== null}>
          {busy === "preview" && <LoaderCircle className="animate-spin" />}
          Check &amp; preview
        </Button>
      </div>

      {preview && !preview.fatal && (
        <div className="rounded-xl border bg-card">
          <div className="flex flex-wrap items-center gap-2 border-b p-4">
            <Badge variant="success">{preview.valid} ready</Badge>
            {preview.invalid > 0 && <Badge variant="danger">{preview.invalid} with errors</Badge>}
            {preview.duplicates > 0 && <Badge variant="warning">{preview.duplicates} duplicates</Badge>}
            <span className="text-sm text-muted-foreground">of {preview.total} rows</span>
            <div className="ml-auto inline-flex rounded-lg border bg-muted p-0.5">
              {(["all", "problems"] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setShow(v)}
                  aria-pressed={show === v}
                  className={cn("h-8 rounded-md px-3 text-sm font-medium", show === v ? "bg-card shadow-sm" : "text-muted-foreground")}
                >
                  {v === "all" ? "All rows" : "Only problems"}
                </button>
              ))}
            </div>
          </div>
          <div className="max-h-[32rem] overflow-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-muted/95 text-left backdrop-blur">
                <tr>
                  <th className="px-3 py-2 font-semibold">Row</th>
                  <th className="px-3 py-2 font-semibold">Status</th>
                  <th className="px-3 py-2 font-semibold">Topic</th>
                  <th className="px-3 py-2 font-semibold">Question</th>
                  <th className="px-3 py-2 font-semibold">Ans</th>
                  <th className="px-3 py-2 font-semibold">Source</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.line} className={cn("border-t align-top", r.errors.length && "bg-danger-soft/40")}>
                    <td className="px-3 py-2 tabular-nums text-muted-foreground">{r.line}</td>
                    <td className="px-3 py-2">
                      {r.errors.length ? (
                        <span className="flex items-start gap-1 text-danger-soft-foreground">
                          <XCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                          <span>{r.errors.join("; ")}</span>
                        </span>
                      ) : r.warnings.length ? (
                        <span className="flex items-start gap-1 text-warning-soft-foreground">
                          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                          <span>{r.warnings.join("; ")}</span>
                        </span>
                      ) : (
                        <CheckCircle2 className="size-4 text-success" aria-label="OK" />
                      )}
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">{r.topicSlug || "—"}</td>
                    <td className="max-w-md px-3 py-2">
                      <span className="line-clamp-2 whitespace-pre-line">{r.question || "—"}</span>
                    </td>
                    <td className="px-3 py-2 uppercase">{r.correct || "—"}</td>
                    <td className="px-3 py-2">
                      {r.source}
                      {r.pyqYear ? ` ${r.pyqYear}` : ""}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="space-y-3 border-t p-4">
            <label className="flex items-start gap-3 text-sm">
              <input type="checkbox" checked={verifyNonAi} onChange={(e) => setVerifyNonAi(e.target.checked)} className="mt-0.5 size-5 accent-[var(--primary)]" />
              <span>
                <span className="font-medium">Mark manual and PYQ questions as verified</span>
                <span className="block text-muted-foreground">AI questions are always imported as unverified.</span>
              </span>
            </label>
            <label className="flex items-start gap-3 text-sm">
              <input type="checkbox" checked={publish} onChange={(e) => setPublish(e.target.checked)} className="mt-0.5 size-5 accent-[var(--primary)]" />
              <span className="font-medium">Publish imported questions</span>
            </label>
            <Button type="button" onClick={runImport} disabled={preview.valid === 0 || busy !== null}>
              {busy === "import" && <LoaderCircle className="animate-spin" />}
              Import {preview.valid} question{preview.valid === 1 ? "" : "s"}
              {preview.total - preview.valid > 0 ? ` (skip ${preview.total - preview.valid})` : ""}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
