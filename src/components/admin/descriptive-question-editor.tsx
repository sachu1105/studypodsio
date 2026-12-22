"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { textareaClass } from "@/components/admin/form";
import { MarkdownContent } from "@/components/content/markdown";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import type { DescriptiveQuestion } from "@/db/schema";
import { saveDescriptiveQuestion } from "@/lib/actions/admin/descriptive";
import { cn, countWords, fmtNum } from "@/lib/utils";

type Row = { point: string; marks: string };
type Draft = {
  topicId: string;
  pyqPaperId: string;
  pyqQuestionNo: string;
  promptMd: string;
  passageMd: string;
  instructionsMd: string;
  wordLimit: string;
  marks: string;
  suggestedMinutes: string;
  modelAnswerMd: string;
  rubric: Row[];
  isImportant: boolean;
  isPublished: boolean;
};

const num = (v: string) => (v.trim() === "" ? null : Number(v));

function draftFrom(q: DescriptiveQuestion | null, d: { topicId: string; paperId: string; questionNo: number | null }): Draft {
  return {
    topicId: q?.topicId ?? d.topicId,
    pyqPaperId: q?.pyqPaperId ?? d.paperId,
    pyqQuestionNo: String(q?.pyqQuestionNo ?? d.questionNo ?? ""),
    promptMd: q?.promptMd ?? "",
    passageMd: q?.passageMd ?? "",
    instructionsMd: q?.instructionsMd ?? "",
    wordLimit: q?.wordLimit ? String(q.wordLimit) : "",
    marks: String(q?.marks ?? 10),
    suggestedMinutes: q?.suggestedMinutes ? String(q.suggestedMinutes) : "",
    modelAnswerMd: q?.modelAnswerMd ?? "",
    rubric: q?.rubric.length ? q.rubric.map((r) => ({ point: r.point, marks: String(r.marks) })) : [{ point: "", marks: "" }],
    isImportant: q?.isImportant ?? false,
    isPublished: q?.isPublished ?? true,
  };
}

function Err({ id, msg }: { id: string; msg?: string }) {
  return msg ? (
    <p id={id} className="mt-1 text-sm text-danger-soft-foreground" role="alert">
      {msg}
    </p>
  ) : null;
}

export function DescriptiveQuestionEditor({
  question,
  types,
  papers,
  defaultTopicId = "",
  defaultPaperId = "",
  defaultQuestionNo = null,
}: {
  question: DescriptiveQuestion | null;
  types: { value: string; label: string }[];
  papers: { value: string; label: string }[];
  defaultTopicId?: string;
  defaultPaperId?: string;
  defaultQuestionNo?: number | null;
}) {
  const router = useRouter();
  const uid = useId();
  const editing = Boolean(question);
  const [d, setD] = useState<Draft>(() =>
    draftFrom(question, { topicId: defaultTopicId || types[0]?.value || "", paperId: defaultPaperId, questionNo: defaultQuestionNo }),
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState(false);
  const promptRef = useRef<HTMLTextAreaElement>(null);

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }));
  const setRow = (i: number, patch: Partial<Row>) => set("rubric", d.rubric.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const err = (k: string) => errors[k];
  const described = (k: string) => (errors[k] ? `${uid}-${k}-error` : undefined);

  const marks = Number(d.marks) || 0;
  const rubricRows = d.rubric.filter((r) => r.point.trim() || r.marks.trim());
  const rubricTotal = rubricRows.reduce((a, r) => a + (Number(r.marks) || 0), 0);
  const modelWords = countWords(d.modelAnswerMd);
  const limit = num(d.wordLimit);

  async function save(next: boolean) {
    if (busy) return;
    setBusy(true);
    const res = await saveDescriptiveQuestion({
      id: question?.id ?? null,
      topicId: d.topicId,
      pyqPaperId: d.pyqPaperId || null,
      pyqQuestionNo: d.pyqPaperId ? num(d.pyqQuestionNo) : null,
      promptMd: d.promptMd,
      passageMd: d.passageMd,
      instructionsMd: d.instructionsMd,
      wordLimit: num(d.wordLimit),
      marks: Number(d.marks),
      suggestedMinutes: num(d.suggestedMinutes),
      modelAnswerMd: d.modelAnswerMd,
      rubric: rubricRows.map((r) => ({ point: r.point, marks: Number(r.marks) })),
      isImportant: d.isImportant,
      isPublished: d.isPublished,
      sortOrder: question?.sortOrder ?? 0,
    }).catch(() => null);
    setBusy(false);
    if (!res) return void toast.error("Could not save. Check your connection and try again.");
    setErrors(res.errors ?? {});
    if (!res.ok) {
      toast.error(res.message ?? "Please fix the highlighted fields.");
      const first = Object.keys(res.errors ?? {})[0];
      if (first) document.querySelector<HTMLElement>(`[data-field="${first.split(".")[0]}"]`)?.focus();
      return;
    }
    toast.success(res.message);
    if (next) {
      // Keep the type and paper; move to the next question number.
      const no = num(d.pyqQuestionNo);
      setD(draftFrom(null, { topicId: d.topicId, paperId: d.pyqPaperId, questionNo: d.pyqPaperId && no ? no + 1 : null }));
      setErrors({});
      promptRef.current?.focus();
      window.scrollTo({ top: 0 });
      return;
    }
    if (!editing && res.id) router.replace(`/admin/descriptive/questions/${res.id}`);
    else router.refresh();
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        void save(!editing);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <div data-field="topicId" tabIndex={-1}>
          <Label htmlFor={`${uid}-type`}>Writing type</Label>
          <Select id={`${uid}-type`} className="mt-1.5" value={d.topicId} onValueChange={(v) => set("topicId", v)} options={types} invalid={Boolean(err("topicId"))} />
          <Err id={`${uid}-topicId-error`} msg={err("topicId")} />
        </div>
        <div className="grid grid-cols-[minmax(0,1fr)_6rem] gap-3">
          <div data-field="pyqPaperId" tabIndex={-1}>
            <Label htmlFor={`${uid}-paper`}>Previous-year paper</Label>
            <Select
              id={`${uid}-paper`}
              className="mt-1.5"
              value={d.pyqPaperId}
              emptyLabel="Not from a paper"
              onValueChange={(v) => set("pyqPaperId", v)}
              options={papers}
              invalid={Boolean(err("pyqPaperId"))}
            />
            <Err id={`${uid}-pyqPaperId-error`} msg={err("pyqPaperId")} />
          </div>
          {d.pyqPaperId && (
            <div>
              <Label htmlFor={`${uid}-no`}>Q no.</Label>
              <Input
                id={`${uid}-no`}
                data-field="pyqQuestionNo"
                inputMode="numeric"
                className="mt-1.5"
                value={d.pyqQuestionNo}
                onChange={(e) => set("pyqQuestionNo", e.target.value.replace(/\D/g, ""))}
                aria-invalid={Boolean(err("pyqQuestionNo")) || undefined}
                aria-describedby={described("pyqQuestionNo")}
              />
              <Err id={`${uid}-pyqQuestionNo-error`} msg={err("pyqQuestionNo")} />
            </div>
          )}
        </div>
      </div>

      <div>
        <Label htmlFor={`${uid}-prompt`}>Question</Label>
        <textarea
          id={`${uid}-prompt`}
          ref={promptRef}
          data-field="promptMd"
          value={d.promptMd}
          onChange={(e) => set("promptMd", e.target.value)}
          rows={4}
          autoFocus={!editing}
          aria-invalid={Boolean(err("promptMd")) || undefined}
          aria-describedby={described("promptMd")}
          className={cn(textareaClass, "mt-1.5")}
        />
        <Err id={`${uid}-promptMd-error`} msg={err("promptMd")} />
      </div>

      <div>
        <Label htmlFor={`${uid}-passage`}>
          Passage <span className="font-normal text-muted-foreground">(précis, comprehension, translation)</span>
        </Label>
        <textarea
          id={`${uid}-passage`}
          data-field="passageMd"
          value={d.passageMd}
          onChange={(e) => set("passageMd", e.target.value)}
          rows={d.passageMd ? 8 : 2}
          className={cn(textareaClass, "mt-1.5")}
        />
        {d.passageMd.trim() && (
          <p className="mt-1 text-sm text-muted-foreground">
            {countWords(d.passageMd)} words{limit ? "" : `; a third is about ${Math.round(countWords(d.passageMd) / 3)}`}
          </p>
        )}
      </div>

      <div>
        <Label htmlFor={`${uid}-instr`}>
          Instructions <span className="font-normal text-muted-foreground">(optional)</span>
        </Label>
        <textarea
          id={`${uid}-instr`}
          value={d.instructionsMd}
          onChange={(e) => set("instructionsMd", e.target.value)}
          rows={2}
          className={cn(textareaClass, "mt-1.5")}
        />
      </div>

      <div className="grid grid-cols-3 gap-3 sm:max-w-lg">
        {(
          [
            ["wordLimit", "Word limit"],
            ["marks", "Marks"],
            ["suggestedMinutes", "Minutes"],
          ] as const
        ).map(([k, label]) => (
          <div key={k}>
            <Label htmlFor={`${uid}-${k}`}>{label}</Label>
            <Input
              id={`${uid}-${k}`}
              data-field={k}
              inputMode="decimal"
              className="mt-1.5"
              value={d[k]}
              onChange={(e) => set(k, e.target.value.replace(/[^\d.]/g, ""))}
              aria-invalid={Boolean(err(k)) || undefined}
              aria-describedby={described(k)}
            />
            <Err id={`${uid}-${k}-error`} msg={err(k)} />
          </div>
        ))}
      </div>

      <div>
        <div className="flex items-end justify-between gap-3">
          <Label htmlFor={`${uid}-model`}>Model answer</Label>
          <button type="button" className="text-sm font-medium text-primary hover:underline" onClick={() => setPreview((p) => !p)} aria-pressed={preview}>
            {preview ? "Edit" : "Preview"}
          </button>
        </div>
        {preview ? (
          <div className="mt-1.5 min-h-40 rounded-lg border bg-card p-4">
            {d.modelAnswerMd.trim() ? <MarkdownContent>{d.modelAnswerMd}</MarkdownContent> : <p className="text-muted-foreground">Empty.</p>}
          </div>
        ) : (
          <textarea
            id={`${uid}-model`}
            data-field="modelAnswerMd"
            value={d.modelAnswerMd}
            onChange={(e) => set("modelAnswerMd", e.target.value)}
            rows={10}
            aria-invalid={Boolean(err("modelAnswerMd")) || undefined}
            aria-describedby={described("modelAnswerMd") ?? `${uid}-model-hint`}
            className={cn(textareaClass, "mt-1.5")}
          />
        )}
        {err("modelAnswerMd") ? (
          <Err id={`${uid}-modelAnswerMd-error`} msg={err("modelAnswerMd")} />
        ) : (
          <p id={`${uid}-model-hint`} className={cn("mt-1 text-sm", limit && modelWords > limit * 1.1 ? "text-warning-soft-foreground" : "text-muted-foreground")}>
            {modelWords} words{limit ? ` (limit ${limit})` : ""}. Markdown: **bold**, line breaks kept.
          </p>
        )}
      </div>

      <fieldset data-field="rubric" tabIndex={-1}>
        <legend className="text-sm font-medium">Marking points</legend>
        <p className="text-sm text-muted-foreground">Students tick the points their answer covers to score themselves.</p>
        <ol className="mt-3 space-y-2">
          {d.rubric.map((r, i) => (
            <li key={i} className="flex items-start gap-2">
              <span className="mt-3 w-5 shrink-0 text-right text-sm text-muted-foreground tabular-nums">{i + 1}.</span>
              <div className="min-w-0 flex-1">
                <label className="sr-only" htmlFor={`${uid}-rp-${i}`}>
                  Point {i + 1}
                </label>
                <Input
                  id={`${uid}-rp-${i}`}
                  value={r.point}
                  placeholder="Correct format: address, date, subject, salutation"
                  onChange={(e) => setRow(i, { point: e.target.value })}
                  aria-invalid={Boolean(err(`rubric.${i}.point`)) || undefined}
                />
                <Err id={`${uid}-rp-${i}-error`} msg={err(`rubric.${i}.point`) ?? err(`rubric.${i}.marks`)} />
              </div>
              <label className="sr-only" htmlFor={`${uid}-rm-${i}`}>
                Marks for point {i + 1}
              </label>
              <Input
                id={`${uid}-rm-${i}`}
                className="w-20 text-right"
                inputMode="decimal"
                placeholder="0"
                value={r.marks}
                onChange={(e) => setRow(i, { marks: e.target.value.replace(/[^\d.]/g, "") })}
                aria-invalid={Boolean(err(`rubric.${i}.marks`)) || undefined}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={`Remove point ${i + 1}`}
                onClick={() => set("rubric", d.rubric.length > 1 ? d.rubric.filter((_, j) => j !== i) : [{ point: "", marks: "" }])}
              >
                <Trash2 />
              </Button>
            </li>
          ))}
        </ol>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <Button type="button" variant="outline" size="sm" onClick={() => set("rubric", [...d.rubric, { point: "", marks: "" }])}>
            <Plus /> Add point
          </Button>
          <p
            className={cn(
              "text-sm tabular-nums",
              rubricRows.length && rubricTotal !== marks ? "text-warning-soft-foreground" : "text-muted-foreground",
            )}
            aria-live="polite"
          >
            Points add up to {fmtNum(rubricTotal)} of {fmtNum(marks)} marks
            {rubricRows.length > 0 && rubricTotal !== marks && "; check the split"}
          </p>
        </div>
      </fieldset>

      <div className="flex flex-wrap gap-6 rounded-lg bg-subtle p-3">
        <label className="flex cursor-pointer items-center gap-2 text-sm">
          <input type="checkbox" checked={d.isImportant} onChange={(e) => set("isImportant", e.target.checked)} className="size-5 rounded accent-[var(--primary)]" />
          Important question
        </label>
        <label className="flex cursor-pointer items-center gap-2 text-sm">
          <input type="checkbox" checked={d.isPublished} onChange={(e) => set("isPublished", e.target.checked)} className="size-5 rounded accent-[var(--primary)]" />
          Published
        </label>
      </div>

      <div className="flex flex-wrap items-center gap-3 border-t pt-4">
        {!editing && (
          <Button onClick={() => void save(true)} disabled={busy}>
            {busy && <LoaderCircle className="animate-spin" />} Save &amp; add next
          </Button>
        )}
        <Button variant={editing ? "primary" : "outline"} onClick={() => void save(false)} disabled={busy}>
          {busy && editing && <LoaderCircle className="animate-spin" />} {editing ? "Save question" : "Save"}
        </Button>
        <span className="text-sm text-muted-foreground">
          <kbd className="rounded border px-1 font-mono text-xs">Ctrl</kbd>+<kbd className="rounded border px-1 font-mono text-xs">Enter</kbd>{" "}
          {editing ? "saves" : "saves and starts the next"}
        </span>
      </div>
    </div>
  );
}
