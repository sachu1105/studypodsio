"use client";

import {
  AlertTriangle,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  Download,
  FileJson,
  ListChecks,
  LoaderCircle,
  Network,
  Newspaper,
  PenLine,
  RotateCcw,
  ScrollText,
  Settings2,
  Upload,
  X,
  XCircle,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useId, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { textareaClass } from "@/components/admin/form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { commitJsonImport, validateJsonImport } from "@/lib/actions/admin/import";
import { CA_CATEGORIES } from "@/lib/ca/constants";
import { buildClaudePrompt } from "@/lib/import/claude-prompt";
import type { ImportIssue, ImportReport, ImportRow } from "@/lib/import/engine";
import type { ExportChoices } from "@/lib/import/export";
import {
  detectImportType,
  EXPORT_TYPES,
  IMPORT_TEMPLATES,
  IMPORT_TYPE_LABELS,
  IMPORT_TYPES,
  type ExportType,
  type ImportType,
} from "@/lib/import/schemas";
import { cn } from "@/lib/utils";

type Options = { createMissingTopics: boolean; verify: boolean; publish: boolean; skipDuplicates: boolean };

const OPTION_INFO: { key: keyof Options; label: string; short: string; hint: string; types: ImportType[] }[] = [
  {
    key: "publish",
    label: "Publish right away",
    short: "published",
    hint: "Untick to import everything hidden, so you can review it first.",
    types: ["syllabus", "questions", "pyq", "descriptive", "topics", "current_affairs"],
  },
  {
    key: "verify",
    label: "Mark questions as verified",
    short: "verified",
    hint: 'Questions with source "ai" always stay unverified.',
    types: ["questions", "pyq"],
  },
  {
    key: "skipDuplicates",
    label: "Skip questions that already exist",
    short: "duplicates skipped",
    hint: "Same topic and same question text, ignoring case, spaces and punctuation.",
    types: ["questions", "descriptive", "current_affairs"],
  },
  {
    key: "createMissingTopics",
    label: "Create topics that don't exist yet",
    short: "new topics created",
    hint: "An unknown topic becomes a new, hidden topic instead of an error. Needs the subject on each question.",
    types: ["questions", "pyq", "descriptive"],
  },
];

/** Wording that differs for one format. */
const OPTION_TEXT: Partial<Record<ImportType, Partial<Record<keyof Options, { label: string; hint: string }>>>> = {
  current_affairs: {
    publish: {
      label: "Publish right away",
      hint: "Every item then needs a source_url. Untick to save drafts and approve them in Stories.",
    },
    skipDuplicates: {
      label: "Skip news that's already there",
      hint: "Same title on the same date (ignoring case and punctuation), or the same source link with a similar title.",
    },
  },
};

const TYPE_INFO: Record<ImportType, { icon: LucideIcon; title: string; desc: string; fields: [string, string][] }> = {
  syllabus: {
    icon: Network,
    title: "Syllabus",
    desc: "Subjects, topics and optional subtopics, with their notes.",
    fields: [
      ["subjects[]", "slug, name, optional marks"],
      ["subjects[].topics[]", "slug, title, content_md (notes in Markdown)"],
      ["topics[].subtopics[]", "Optional. Same fields as a topic, one level deep"],
      ["existing slugs", "Updated in place. New slugs are created"],
    ],
  },
  questions: {
    icon: ListChecks,
    title: "Questions",
    desc: "MCQs into the question bank, for topic practice and quick tests.",
    fields: [
      ["topic", "Slug of a topic or subtopic. subject is optional"],
      ["question", "The question text"],
      ["options", "Exactly 4 answers, in order A, B, C, D"],
      ["answer", "A, B, C or D"],
      ["explanation", "Optional. Shown after answering"],
      ["difficulty, important", "Optional. easy / medium / hard, and true / false"],
    ],
  },
  pyq: {
    icon: ScrollText,
    title: "Previous year paper",
    desc: "A whole objective paper: creates the paper, its questions and the timed full test.",
    fields: [
      ["paper.year, paper.title", "Which paper this is"],
      ["paper.type", 'Always "objective"'],
      ["paper.duration_minutes", "Length of the full test"],
      ["paper.negative_mark", "Optional. Marks lost per wrong answer, e.g. 0.25"],
      ["questions[].no", "Question number in the paper"],
      ["questions[]", "Same fields as questions, with a topic each"],
    ],
  },
  descriptive: {
    icon: PenLine,
    title: "Descriptive",
    desc: "Written-answer questions: a descriptive paper, or practice questions.",
    fields: [
      ["paper", "Optional. Only for a real previous paper"],
      ["writing_type", "Slug of the writing type, e.g. precis, letter, essay"],
      ["prompt, passage", "The question, and the text it is based on"],
      ["marks, word_limit", "Marks, and an optional word limit"],
      ["model_answer, rubric", "Optional. Shown after the student submits"],
    ],
  },
  topics: {
    icon: BookOpen,
    title: "Notes only",
    desc: "Update the notes of some topics without sending the whole syllabus.",
    fields: [
      ["subject", "Slug of an existing subject"],
      ["slug, title", "The topic's slug and name. A known slug is updated"],
      ["parent", "Optional. A topic slug: makes this a subtopic"],
      ["content_md", "The notes, in Markdown"],
    ],
  },
  current_affairs: {
    icon: Newspaper,
    title: "Current affairs",
    desc: "A day's news items in your own words, with optional MCQs.",
    fields: [
      ["date, source", "Optional. The default date and source for every item"],
      ["news[].title", "A short factual headline"],
      ["news[].summary", "3–5 lines in your own words. **bold** works"],
      ["news[].category", CA_CATEGORIES.join(", ")],
      ["news[].source_url", "Link to the original. Needed to publish"],
      ["news[].event_date, source", "Optional. Override the file's date or source"],
      ["news[].mcqs[]", "Optional. question, options (4), answer, explanation"],
    ],
  },
};

const STATUS: Record<ImportRow["status"], { label: string; variant: "success" | "primary" | "warning" | "danger" }> = {
  new: { label: "New", variant: "success" },
  update: { label: "Update", variant: "primary" },
  duplicate: { label: "Skipped", variant: "warning" },
  error: { label: "Error", variant: "danger" },
};

const NOUN: Record<ImportType, [string, string]> = {
  syllabus: ["item", "items"],
  questions: ["question", "questions"],
  pyq: ["question", "questions"],
  descriptive: ["question", "questions"],
  topics: ["topic", "topics"],
  current_affairs: ["news item", "news items"],
};
const plural = (n: number, [one, many]: [string, string]) => `${n} ${n === 1 ? one : many}`;

function download(filename: string, data: unknown) {
  const blob = new Blob([`${JSON.stringify(data, null, 2)}\n`], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement("a"), { href: url, download: filename });
  a.click();
  URL.revokeObjectURL(url);
}

/** Claude answers in a ```json fence: accept the text with or without it. */
function stripFence(text: string) {
  const m = text.match(/^\s*```(?:json)?\s*\n([\s\S]*?)\n\s*```\s*$/i);
  return m ? m[1] : text;
}

/** A quick, local look at the text: its type and size, before the real check. */
function peek(text: string): { ok: true; type: ImportType | null; count: string | null } | { ok: false } | null {
  if (!text.trim()) return null;
  try {
    const data = JSON.parse(text) as Record<string, unknown>;
    const type = detectImportType(data);
    const len = (x: unknown) => (Array.isArray(x) ? x.length : 0);
    let count: string | null = null;
    if (type === "syllabus") {
      const subs = Array.isArray(data.subjects) ? (data.subjects as Record<string, unknown>[]) : [];
      const topics = subs.reduce((n, s) => n + len(s?.topics), 0);
      count = `${plural(subs.length, ["subject", "subjects"])}, ${plural(topics, ["topic", "topics"])}`;
    } else if (type === "topics") count = plural(len(data.topics), NOUN.topics);
    else if (type === "current_affairs") count = plural(len(data.news), NOUN.current_affairs);
    else if (type) count = plural(len(data.questions), NOUN[type]);
    return { ok: true, type, count };
  } catch {
    return { ok: false };
  }
}

/**
 * `lockedType`: import only that format, with no format picker and no export tab
 * (used by Current affairs → Import JSON).
 */
export function JsonImporter({
  choices,
  initialType,
  lockedType,
}: {
  choices: ExportChoices;
  initialType?: ImportType;
  lockedType?: ImportType;
}) {
  const [tab, setTab] = useState<"import" | "export">("import");
  const id = useId();
  if (lockedType) return <ImportFlow initialType={lockedType} locked choices={choices} />;
  return (
    <div className="space-y-5">
      <div role="tablist" aria-label="Import or export" className="inline-flex rounded-full border bg-card p-1">
        {(["import", "export"] as const).map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            id={`${id}-${t}-tab`}
            aria-selected={tab === t}
            aria-controls={`${id}-${t}`}
            onClick={() => setTab(t)}
            className={cn(
              "inline-flex h-9 items-center gap-2 rounded-full px-4 text-sm font-medium transition-colors",
              tab === t ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            {t === "import" ? <Upload className="size-4" aria-hidden="true" /> : <Download className="size-4" aria-hidden="true" />}
            {t === "import" ? "Add content" : "Export / backup"}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`${id}-import`} aria-labelledby={`${id}-import-tab`} hidden={tab !== "import"}>
        <ImportFlow initialType={initialType} choices={choices} />
      </div>
      <div role="tabpanel" id={`${id}-export`} aria-labelledby={`${id}-export-tab`} hidden={tab !== "export"}>
        <ExportPanel choices={choices} />
      </div>
    </div>
  );
}

function Step({
  n,
  title,
  done,
  children,
  aside,
  labelId,
}: {
  n: number;
  title: string;
  done?: boolean;
  children: React.ReactNode;
  aside?: React.ReactNode;
  labelId: string;
}) {
  return (
    <section aria-labelledby={labelId} className="rounded-xl border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={labelId} className="flex items-center gap-3 font-medium">
          <span
            className={cn(
              "inline-flex size-7 shrink-0 items-center justify-center rounded-full text-sm font-semibold",
              done ? "bg-success-soft text-success-soft-foreground" : "bg-muted text-foreground",
            )}
          >
            {done ? <Check className="size-4" aria-label="Done" /> : n}
          </span>
          {title}
        </h2>
        {aside}
      </div>
      <div className="mt-4">{children}</div>
    </section>
  );
}

function ImportFlow({ initialType, locked = false, choices }: { initialType?: ImportType; locked?: boolean; choices: ExportChoices }) {
  const [type, setType] = useState<ImportType>(initialType ?? "questions");
  const [text, setText] = useState("");
  const [fileName, setFileName] = useState<string | null>(null);
  const [options, setOptions] = useState<Options>({ createMissingTopics: false, verify: true, publish: true, skipDuplicates: true });
  const [report, setReport] = useState<ImportReport | null>(null);
  /** The input the report belongs to: Import is only offered for exactly what was checked. */
  const [checkedKey, setCheckedKey] = useState<string | null>(null);
  const [busy, setBusy] = useState<"check" | "import" | null>(null);
  const [filter, setFilter] = useState<"all" | "problems">("all");
  const [examSlug, setExamSlug] = useState(choices.exams[0]?.slug ?? "");
  const textRef = useRef<HTMLTextAreaElement>(null);
  const id = useId();

  const key = JSON.stringify([type, text, options]);
  const fresh = Boolean(report && checkedKey === key);
  const canImport = Boolean(fresh && report?.dryRun && !report.errors.length && report.counts.new + report.counts.update > 0);
  const toSave = report ? report.counts.new + report.counts.update : 0;
  const info = useMemo(() => peek(text), [text]);
  const hasText = text.trim().length > 0;
  const committed = Boolean(report?.committed);
  const visibleOptions = OPTION_INFO.filter((o) => o.types.includes(type)).map((o) => ({ ...o, ...OPTION_TEXT[type]?.[o.key] }));
  /** In locked mode, JSON of another format is reported instead of switching to it. */
  const otherFormat = locked && info?.ok === true && info.type && info.type !== type ? info.type : null;
  const optionSummary = visibleOptions.map((o) => (options[o.key] ? o.short : `not ${o.short}`)).join(" · ");
  const exam = choices.exams.find((e) => e.slug === examSlug);

  function reset() {
    setReport(null);
    setCheckedKey(null);
  }

  /** Every way text arrives goes through here: the type follows what the JSON looks like. */
  function takeText(raw: string, name: string | null) {
    const next = stripFence(raw);
    setText(next);
    setFileName(name);
    reset();
    const p = peek(next);
    if (!locked && p?.ok && p.type && p.type !== type) {
      setType(p.type);
      toast.message(`This looks like a ${TYPE_INFO[p.type].title.toLowerCase()} file. Switched to that.`);
    }
  }

  async function onFile(file: File) {
    if (file.size > 5_000_000) return void toast.error("The file is too large (max 5 MB).");
    takeText(await file.text(), file.name);
  }

  async function copyPrompt() {
    try {
      await navigator.clipboard.writeText(buildClaudePrompt(type, exam));
      toast.success("Prompt copied. Paste it into Claude, add your material at the end, then paste Claude's JSON in step 2.");
    } catch {
      toast.error("Couldn't copy. Allow clipboard access and try again.");
    }
  }

  async function check() {
    setBusy("check");
    try {
      const res = await validateJsonImport({ type, text, options });
      setReport(res);
      setCheckedKey(key);
      setFilter(res.errors.length ? "problems" : "all");
      if (res.errors.length) toast.error(`${plural(res.errors.length, ["problem", "problems"])} found. Nothing was saved.`);
    } catch {
      toast.error("Could not check the file. Try again.");
    } finally {
      setBusy(null);
    }
  }

  async function commit() {
    setBusy("import");
    try {
      const res = await commitJsonImport({ type, text, options });
      setReport(res);
      setCheckedKey(key);
      if (res.committed) {
        toast.success("Import complete.");
        setText("");
        setFileName(null);
      } else toast.error("The import failed. Nothing was saved.");
    } catch {
      toast.error("The import failed. Nothing was saved.");
    } finally {
      setBusy(null);
    }
  }

  /** Select the line in the editor so the admin can fix it in place. */
  function goToLine(line: number | null) {
    const el = textRef.current;
    if (!el || !line) return;
    const lines = el.value.split("\n");
    const start = lines.slice(0, line - 1).reduce((n, l) => n + l.length + 1, 0);
    el.scrollIntoView({ block: "center", behavior: "smooth" });
    el.focus({ preventScroll: true });
    el.setSelectionRange(start, start + (lines[line - 1]?.length ?? 0));
    const lh = parseFloat(getComputedStyle(el).lineHeight) || 20;
    el.scrollTop = Math.max(0, (line - 4) * lh);
  }

  if (committed && report) {
    return (
      <DoneView
        report={report}
        type={type}
        onAgain={() => {
          reset();
          setFilter("all");
        }}
      />
    );
  }

  const TypeIcon = TYPE_INFO[type].icon;

  return (
    <div className="space-y-4">
      {/* ── Step 1 ─────────────────────────────────────────────── */}
      <Step n={1} title={locked ? "Get the JSON ready" : "What are you adding?"} done={hasText} labelId={`${id}-s1`}>
        {locked ? (
          <p className="text-sm text-muted-foreground">{TYPE_INFO[type].desc} One file a day works well: set the day in &quot;date&quot; at the top.</p>
        ) : (
        <div role="radiogroup" aria-labelledby={`${id}-s1`} className="grid grid-cols-[minmax(0,1fr)] gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {IMPORT_TYPES.map((t) => {
            const Icon = TYPE_INFO[t].icon;
            const on = type === t;
            return (
              <button
                key={t}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => {
                  setType(t);
                  reset();
                }}
                className={cn(
                  "relative flex items-start gap-3 rounded-lg border p-3 text-left transition-colors",
                  on ? "border-primary bg-primary-soft" : "hover:bg-muted",
                )}
              >
                <span
                  className={cn(
                    "inline-flex size-9 shrink-0 items-center justify-center rounded-lg",
                    on ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground",
                  )}
                >
                  <Icon className="size-5" aria-hidden="true" />
                </span>
                <span className="min-w-0 pr-6">
                  <span className={cn("block font-medium", on && "text-primary-soft-foreground")}>{TYPE_INFO[t].title}</span>
                  <span className="mt-0.5 block text-sm text-muted-foreground">{TYPE_INFO[t].desc}</span>
                </span>
                {on && <CheckCircle2 className="absolute top-3 right-3 size-5 text-primary" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
        )}

        <div className="mt-4 rounded-lg bg-muted p-3 sm:p-4">
          <p className="text-sm">
            <span className="font-medium">Making the JSON with Claude?</span>{" "}
            <span className="text-muted-foreground">
              {type === "current_affairs"
                ? "Copy the prompt, paste it into a Claude chat, add the day's news at the end, then paste Claude's answer in step 2. It writes the summaries in its own words."
                : "Copy the prompt, paste it into a Claude chat, add your notes or questions at the end, then paste Claude's answer in step 2. The prompt already lists your syllabus slugs."}
            </span>
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button type="button" size="sm" onClick={copyPrompt}>
              <Copy /> Copy prompt for Claude
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={() => download(IMPORT_TYPE_LABELS[type].file, IMPORT_TEMPLATES[type])}>
              <Download /> Download template
            </Button>
            {choices.exams.length > 1 && type !== "current_affairs" && (
              <Select
                aria-label="Exam for the prompt"
                size="sm"
                className="w-auto min-w-40"
                value={examSlug}
                onValueChange={setExamSlug}
                options={choices.exams.map((e) => ({ value: e.slug, label: e.name }))}
              />
            )}
          </div>
        </div>

        <details className="group mt-3 rounded-lg border">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-2.5 text-sm font-medium [&::-webkit-details-marker]:hidden">
            <span className="flex items-center gap-2">
              <TypeIcon className="size-4 text-muted-foreground" aria-hidden="true" />
              What goes in a {TYPE_INFO[type].title.toLowerCase()} file?
            </span>
            <ChevronDown className="size-4 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden="true" />
          </summary>
          <div className="border-t px-3 py-3">
            <dl className="grid grid-cols-[minmax(0,1fr)] gap-x-4 gap-y-2 text-sm sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)]">
              {TYPE_INFO[type].fields.map(([f, d]) => (
                <div key={f} className="contents">
                  <dt className="font-mono text-xs leading-5 font-medium break-words sm:text-sm">{f}</dt>
                  <dd className="mb-1 text-muted-foreground sm:mb-0">{d}</dd>
                </div>
              ))}
            </dl>
            <Button
              type="button"
              variant="link"
              size="sm"
              className="mt-2 h-auto px-0"
              onClick={() => takeText(`${JSON.stringify(IMPORT_TEMPLATES[type], null, 2)}\n`, null)}
            >
              Put the example in the editor
            </Button>
          </div>
        </details>
      </Step>

      {/* ── Step 2 ─────────────────────────────────────────────── */}
      <Step
        n={2}
        title="Paste the JSON"
        done={hasText}
        labelId={`${id}-s2`}
        aside={
          <div className="flex flex-wrap gap-1">
            <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-3 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground focus-within:ring-3 focus-within:ring-ring/20">
              <Upload className="size-4" aria-hidden="true" /> {hasText ? "Replace with a file" : "Or upload a .json file"}
              <FileInput onFile={onFile} />
            </label>
            {hasText && (
              <Button type="button" variant="ghost" size="sm" onClick={() => takeText("", null)}>
                <X /> Clear
              </Button>
            )}
          </div>
        }
      >
        {hasText && (
          <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-muted px-3 py-2 text-sm">
            <FileJson className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span className="min-w-0 truncate font-medium">{fileName ?? "Pasted JSON"}</span>
            {otherFormat ? (
              <span className="text-warning-soft-foreground">
                This is a {TYPE_INFO[otherFormat].title.toLowerCase()} file.{" "}
                <Link href={`/admin/import?type=${otherFormat}`} className="font-medium underline">
                  Import it in Add content
                </Link>
              </span>
            ) : info?.ok === true && info.type && (
              <span className="text-success">
                {TYPE_INFO[info.type].title}
                {info.count ? ` · ${info.count}` : ""}
              </span>
            )}
            {info?.ok === true && !info.type && <span className="text-warning-soft-foreground">Valid JSON, but not a format this page knows.</span>}
            {info?.ok === false && <span className="text-danger">Not valid JSON yet. Check it to see where.</span>}
          </div>
        )}
        <Label htmlFor={`${id}-json`} className="sr-only">
          JSON
        </Label>
        <textarea
          id={`${id}-json`}
          ref={textRef}
          value={text}
          spellCheck={false}
          onChange={(e) => {
            setText(e.target.value);
            // Follow the format as soon as the JSON is complete; keep the report so errors stay visible while fixing.
            const p = peek(e.target.value);
            if (!locked && p?.ok && p.type && p.type !== type) setType(p.type);
          }}
          onPaste={(e) => {
            const pasted = e.clipboardData.getData("text");
            if (!text.trim() && pasted) {
              e.preventDefault();
              takeText(pasted, null);
            }
          }}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            const f = e.dataTransfer.files?.[0];
            if (f) {
              e.preventDefault();
              void onFile(f);
            }
          }}
          rows={hasText ? 14 : 6}
          placeholder={"Paste Claude's JSON here (Ctrl+V), or drop a .json file.\nThe ```json fence around it is fine."}
          className={cn(textareaClass, "font-mono text-sm leading-5", !hasText && "border-dashed")}
        />
        {hasText && <p className="mt-1.5 text-xs text-muted-foreground">You can edit it here. Problems found by the check link to their line.</p>}
      </Step>

      {/* ── Step 3 ─────────────────────────────────────────────── */}
      <Step n={3} title="Check, then import" labelId={`${id}-s3`}>
        <details className="group rounded-lg border">
          <summary className="flex cursor-pointer list-none items-center gap-3 px-3 py-2.5 text-sm [&::-webkit-details-marker]:hidden">
            <Settings2 className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span className="min-w-0 flex-1">
              <span className="font-medium">Settings: </span>
              <span className="text-muted-foreground">{optionSummary}</span>
            </span>
            <span className="shrink-0 text-sm font-medium text-primary">
              <span className="group-open:hidden">Change</span>
              <span className="hidden group-open:inline">Done</span>
            </span>
          </summary>
          <fieldset className="border-t px-3 py-3">
            <legend className="sr-only">Import settings</legend>
            <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2">
              {visibleOptions.map((o) => (
                <label key={o.key} className="flex items-start gap-3">
                  <input
                    type="checkbox"
                    checked={options[o.key]}
                    onChange={(e) => setOptions((prev) => ({ ...prev, [o.key]: e.target.checked }))}
                    className="mt-0.5 size-5 shrink-0 rounded accent-[var(--primary)]"
                  />
                  <span>
                    <span className="block text-sm font-medium">{o.label}</span>
                    <span className="block text-sm text-muted-foreground">{o.hint}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        </details>

        <NextAction
          hasText={hasText}
          busy={busy}
          report={fresh ? report : null}
          stale={Boolean(report && !fresh)}
          canImport={canImport}
          importLabel={type === "syllabus" ? `Import ${plural(toSave, NOUN.syllabus)}` : `Import ${plural(toSave, NOUN[type])}`}
          onCheck={check}
          onImport={commit}
        />

        {report && <ReportView report={report} type={type} filter={filter} setFilter={setFilter} onLine={goToLine} stale={!fresh} />}
      </Step>
    </div>
  );
}

function FileInput({ onFile }: { onFile: (f: File) => void }) {
  return (
    <input
      type="file"
      accept=".json,application/json"
      className="sr-only"
      onChange={(e) => {
        const f = e.target.files?.[0];
        if (f) onFile(f);
        e.target.value = "";
      }}
    />
  );
}

/** One clear "what to do now" box: check → fix → import. */
function NextAction({
  hasText,
  busy,
  report,
  stale,
  canImport,
  importLabel,
  onCheck,
  onImport,
}: {
  hasText: boolean;
  busy: "check" | "import" | null;
  report: ImportReport | null;
  stale: boolean;
  canImport: boolean;
  importLabel: string;
  onCheck: () => void;
  onImport: () => void;
}) {
  const checkBtn = (label: string, variant: "primary" | "outline") => (
    <Button type="button" onClick={onCheck} disabled={!hasText || busy !== null} variant={variant}>
      {busy === "check" ? <LoaderCircle className="animate-spin" /> : label === "Check again" && <RotateCcw />}
      {label}
    </Button>
  );

  let tone = "bg-muted";
  let icon: React.ReactNode = null;
  let message: React.ReactNode;
  let actions: React.ReactNode;

  if (!hasText) {
    message = "Add a file in step 2 first.";
    actions = checkBtn("Check file", "primary");
  } else if (!report) {
    message = stale ? "You changed something since the last check. Check again before importing." : "Checking is safe: nothing is saved until you press Import.";
    actions = checkBtn(stale ? "Check again" : "Check file", "primary");
  } else if (report.errors.length) {
    tone = "bg-danger-soft text-danger-soft-foreground";
    icon = <XCircle className="size-5 shrink-0" aria-hidden="true" />;
    message = (
      <>
        <span className="font-medium">{plural(report.errors.length, ["problem", "problems"])} to fix.</span> Nothing was saved. Click a line
        number below to jump to it in the editor, fix it, then check again.
      </>
    );
    actions = checkBtn("Check again", "primary");
  } else if (canImport) {
    tone = "bg-success-soft text-success-soft-foreground";
    icon = <CheckCircle2 className="size-5 shrink-0" aria-hidden="true" />;
    message = (
      <>
        <span className="font-medium">Looks good.</span> Review the list below, then import.
        {report.warnings.length > 0 && ` There ${report.warnings.length === 1 ? "is 1 warning" : `are ${report.warnings.length} warnings`}; they won't stop the import.`}
      </>
    );
    actions = (
      <>
        <Button type="button" onClick={onImport} disabled={busy !== null}>
          {busy === "import" && <LoaderCircle className="animate-spin" />}
          {importLabel}
        </Button>
        {checkBtn("Check again", "outline")}
      </>
    );
  } else {
    tone = "bg-warning-soft text-warning-soft-foreground";
    icon = <AlertTriangle className="size-5 shrink-0" aria-hidden="true" />;
    message = "There is nothing new to import: everything in this file is already there.";
    actions = checkBtn("Check again", "outline");
  }

  return (
    <div className={cn("mt-4 flex flex-col gap-3 rounded-lg p-3 sm:flex-row sm:items-center sm:justify-between", tone)} aria-live="polite">
      <p className="flex items-start gap-2 text-sm">
        {icon}
        <span>{message}</span>
      </p>
      <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>
    </div>
  );
}

function IssueList({ issues, tone, onLine }: { issues: ImportIssue[]; tone: "danger" | "warning"; onLine?: (l: number | null) => void }) {
  if (!issues.length) return null;
  const Icon = tone === "danger" ? XCircle : AlertTriangle;
  return (
    <div className={cn("rounded-lg border p-3", tone === "danger" ? "border-danger/30" : "border-warning-soft-foreground/30")}>
      <p className={cn("flex items-center gap-2 text-sm font-medium", tone === "danger" ? "text-danger" : "text-warning-soft-foreground")}>
        <Icon className="size-4" aria-hidden="true" />
        {tone === "danger" ? `${plural(issues.length, ["error", "errors"])}: must be fixed` : `${plural(issues.length, ["warning", "warnings"])}: worth a look`}
      </p>
      <ul className="mt-2 max-h-72 divide-y overflow-y-auto text-sm">
        {issues.map((e, i) => (
          <li key={i} className="flex gap-3 py-1.5">
            {e.line && onLine ? (
              <button
                type="button"
                onClick={() => onLine(e.line)}
                className="h-6 shrink-0 rounded-md bg-muted px-2 font-mono text-xs font-medium hover:bg-primary-soft hover:text-primary-soft-foreground"
              >
                Line {e.line}
              </button>
            ) : (
              <span className="h-6 shrink-0 rounded-md bg-muted px-2 font-mono text-xs leading-6">{e.line ? `Line ${e.line}` : "File"}</span>
            )}
            <span className="pt-0.5">{e.message}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function CountTile({ n, label, tone }: { n: number; label: string; tone?: "success" | "primary" | "warning" | "danger" }) {
  return (
    <div className="rounded-lg border p-3">
      <p
        className={cn(
          "text-2xl font-semibold tabular-nums",
          n > 0 && tone === "success" && "text-success",
          n > 0 && tone === "primary" && "text-primary",
          n > 0 && tone === "warning" && "text-warning-soft-foreground",
          n > 0 && tone === "danger" && "text-danger",
          n === 0 && "text-muted-foreground",
        )}
      >
        {n}
      </p>
      <p className="text-sm text-muted-foreground">{label}</p>
    </div>
  );
}

function ReportView({
  report,
  type,
  filter,
  setFilter,
  onLine,
  stale,
}: {
  report: ImportReport;
  type: ImportType;
  filter: "all" | "problems";
  setFilter: (f: "all" | "problems") => void;
  onLine: (l: number | null) => void;
  stale: boolean;
}) {
  const rows = useMemo(
    () => (filter === "all" ? report.rows : report.rows.filter((r) => r.status === "error" || r.status === "duplicate" || r.note)),
    [report.rows, filter],
  );
  const noun = NOUN[type];
  const problems = report.rows.filter((r) => r.status === "error" || r.status === "duplicate" || r.note).length;

  return (
    <div className={cn("mt-4 space-y-4", stale && "opacity-60")}>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <CountTile n={report.counts.new} label="New" tone="success" />
        <CountTile n={report.counts.update} label="Will update" tone="primary" />
        <CountTile n={report.counts.duplicate} label="Skipped (already there)" tone="warning" />
        <CountTile n={report.errors.length} label="Errors" tone="danger" />
      </div>

      {(report.paper || report.createdTopics.length > 0) && (
        <div className="space-y-1 rounded-lg bg-muted p-3 text-sm">
          {report.paper && (
            <p>
              Paper: <span className="font-medium">{report.paper.title}</span> ({report.paper.year}, {report.paper.type}) will be{" "}
              {report.paper.isNew ? "created" : "updated"}
              {report.paper.questionCount !== undefined && `. Its full test will have ${plural(report.paper.questionCount, noun)}`}.
            </p>
          )}
          {report.createdTopics.length > 0 && <p>New hidden topics: {report.createdTopics.join(", ")}</p>}
        </div>
      )}

      <IssueList issues={report.errors} tone="danger" onLine={onLine} />
      <IssueList issues={report.warnings} tone="warning" onLine={onLine} />

      {report.rows.length > 0 && (
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-medium">Preview</h3>
            <div className="inline-flex rounded-full border p-0.5" role="group" aria-label="Show rows">
              {(["all", "problems"] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  aria-pressed={filter === f}
                  onClick={() => setFilter(f)}
                  className={cn(
                    "h-7 rounded-full px-3 text-xs font-medium",
                    filter === f ? "bg-muted text-foreground" : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {f === "all" ? `All (${report.rows.length})` : `Needs attention (${problems})`}
                </button>
              ))}
            </div>
          </div>
          <div className="mt-2 max-h-[32rem] overflow-auto rounded-lg border" tabIndex={0} role="region" aria-label="Preview of the rows">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-muted text-left text-xs text-muted-foreground">
                <tr>
                  <th scope="col" className="px-3 py-2 font-medium">Line</th>
                  <th scope="col" className="px-3 py-2 font-medium">{type === "topics" ? "Topic" : type === "current_affairs" ? "News" : "Question"}</th>
                  <th scope="col" className="hidden px-3 py-2 font-medium md:table-cell">Where</th>
                  <th scope="col" className="px-3 py-2 font-medium">Result</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {rows.map((r) => (
                  <tr key={r.path} className={r.status === "error" ? "bg-danger-soft/40" : undefined}>
                    <td className="px-3 py-2 align-top font-mono">
                      {r.line ? (
                        <button type="button" onClick={() => onLine(r.line)} className="text-primary underline-offset-2 hover:underline">
                          {r.line}
                        </button>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="px-3 py-2 align-top">
                      <span className="line-clamp-2">{r.label}</span>
                      {r.note && <span className="mt-0.5 block text-xs text-warning-soft-foreground">{r.note}</span>}
                      <span className="mt-0.5 block text-xs text-muted-foreground md:hidden">{r.context}</span>
                    </td>
                    <td className="hidden px-3 py-2 align-top text-muted-foreground md:table-cell">{r.context}</td>
                    <td className="px-3 py-2 align-top">
                      <Badge variant={STATUS[r.status].variant}>{STATUS[r.status].label}</Badge>
                    </td>
                  </tr>
                ))}
                {rows.length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-3 py-6 text-center text-muted-foreground">Nothing needs attention.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

function DoneView({ report, type, onAgain }: { report: ImportReport; type: ImportType; onAgain: () => void }) {
  const noun = NOUN[type];
  const saved = report.counts.new + report.counts.update;
  return (
    <section aria-live="polite" className="rounded-xl border bg-card p-5 sm:p-6">
      <div className="flex items-start gap-3">
        <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-success-soft text-success-soft-foreground">
          <CheckCircle2 className="size-6" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h2 className="text-lg font-medium">Imported {plural(saved, noun)}</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">Everything is saved.</p>
        </div>
      </div>
      <div className="mt-4 grid grid-cols-3 gap-2">
        <CountTile n={report.counts.new} label="New" tone="success" />
        <CountTile n={report.counts.update} label="Updated" tone="primary" />
        <CountTile n={report.counts.duplicate} label="Skipped" tone="warning" />
      </div>
      {(type === "syllabus" || type === "topics") && (
        <p className="mt-4 text-sm">
          <Link href="/admin/exams" className="font-medium text-primary hover:underline">
            Open the syllabus
          </Link>{" "}
          to check it.
        </p>
      )}
      {type === "current_affairs" && (
        <p className="mt-4 text-sm">
          <Link href="/admin/current-affairs" className="font-medium text-primary hover:underline">
            Open Stories
          </Link>{" "}
          to check them. Drafts wait there for your approval.
        </p>
      )}
      {report.paper?.id && (
        <p className="mt-4 text-sm">
          {report.paper.title}: {plural(report.paper.questionCount ?? 0, noun)} in the full test.{" "}
          <Link href={`/admin/pyq/${report.paper.id}`} className="font-medium text-primary hover:underline">
            Open paper
          </Link>
        </p>
      )}
      {report.createdTopics.length > 0 && (
        <p className="mt-3 text-sm">
          New topics ({report.createdTopics.join(", ")}) are hidden. Add notes and publish them in{" "}
          <Link href="/admin/exams" className="font-medium text-primary hover:underline">
            Syllabus &amp; notes
          </Link>
          .
        </p>
      )}
      {report.warnings.length > 0 && (
        <div className="mt-4">
          <IssueList issues={report.warnings} tone="warning" />
        </div>
      )}
      <Button type="button" className="mt-5" onClick={onAgain}>
        <Upload /> Import another file
      </Button>
    </section>
  );
}

function ExportPanel({ choices }: { choices: ExportChoices }) {
  const [type, setType] = useState<ExportType>("syllabus");
  const [exam, setExam] = useState(choices.exams[0]?.slug ?? "");
  const [subject, setSubject] = useState("");
  const [topic, setTopic] = useState("");
  const [paper, setPaper] = useState("");
  const id = useId();

  const examData = choices.exams.find((e) => e.slug === exam);
  const kind = type === "descriptive" ? "descriptive" : "objective";
  const subjects = (examData?.subjects ?? []).filter((x) => type === "topics" || type === "syllabus" || x.kind === kind);
  const topics =
    type === "descriptive"
      ? subjects.flatMap((x) => x.topics)
      : (subjects.find((x) => x.slug === subject)?.topics ?? []);
  const papers = (examData?.papers ?? []).filter((p) => p.type === (type === "pyq" ? "objective" : "descriptive"));

  const params = new URLSearchParams({ type, exam });
  if ((type === "questions" || type === "topics" || type === "syllabus") && subject) params.set("subject", subject);
  if ((type === "questions" || (type === "descriptive" && !paper)) && topic) params.set("topic", topic);
  if ((type === "pyq" || type === "descriptive") && paper) params.set("paper", paper);
  const ready = Boolean(exam) && (type !== "pyq" || Boolean(paper));

  const field = (label: string, control: React.ReactNode) => (
    <div className="min-w-0 space-y-1.5">
      <p className="text-sm font-medium">{label}</p>
      {control}
    </div>
  );

  return (
    <div className="space-y-4">
      <section aria-labelledby={`${id}-e1`} className="rounded-xl border bg-card p-4 sm:p-5">
        <h2 id={`${id}-e1`} className="font-medium">What do you want to download?</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          You get a JSON file in the same format as the import, so you can back up, edit in bulk and import it again.
        </p>
        <div role="radiogroup" aria-labelledby={`${id}-e1`} className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {EXPORT_TYPES.map((t) => {
            const Icon = TYPE_INFO[t].icon;
            const on = type === t;
            return (
              <button
                key={t}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => {
                  setType(t);
                  setSubject("");
                  setTopic("");
                  setPaper("");
                }}
                className={cn(
                  "flex items-center gap-3 rounded-lg border p-3 text-left transition-colors",
                  on ? "border-primary bg-primary-soft" : "hover:bg-muted",
                )}
              >
                <Icon className={cn("size-5 shrink-0", on ? "text-primary" : "text-muted-foreground")} aria-hidden="true" />
                <span className={cn("font-medium", on && "text-primary-soft-foreground")}>{TYPE_INFO[t].title}</span>
                {on && <CheckCircle2 className="ml-auto size-5 text-primary" aria-hidden="true" />}
              </button>
            );
          })}
        </div>

        <div className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2">
          {choices.exams.length > 1 &&
            field(
              "Exam",
              <Select aria-label="Exam" value={exam} onValueChange={setExam} options={choices.exams.map((e) => ({ value: e.slug, label: e.name }))} />,
            )}
          {(type === "questions" || type === "topics" || type === "syllabus") &&
            field(
              "Subject",
              <Select
                aria-label="Subject"
                value={subject}
                emptyLabel="All subjects"
                onValueChange={(v) => {
                  setSubject(v);
                  setTopic("");
                }}
                options={subjects.map((x) => ({ value: x.slug, label: x.name }))}
              />,
            )}
          {type === "questions" &&
            subject &&
            field(
              "Topic",
              <Select aria-label="Topic" value={topic} emptyLabel="All topics" onValueChange={setTopic} options={topics.map((t) => ({ value: t.slug, label: t.parent ? `— ${t.title}` : t.title }))} />,
            )}
          {(type === "pyq" || type === "descriptive") &&
            field(
              "Paper",
              <Select
                aria-label="Paper"
                value={paper}
                placeholder={type === "pyq" ? "Choose a paper" : undefined}
                emptyLabel={type === "descriptive" ? "No paper: practice questions" : undefined}
                onValueChange={setPaper}
                options={papers.map((p) => ({ value: p.id, label: p.title }))}
              />,
            )}
          {type === "descriptive" &&
            !paper &&
            field(
              "Writing type",
              <Select aria-label="Writing type" value={topic} emptyLabel="All writing types" onValueChange={setTopic} options={topics.map((t) => ({ value: t.slug, label: t.title }))} />,
            )}
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <Button asChild={ready} disabled={!ready}>
            {ready ? (
              <a href={`/admin/export?${params}`} download>
                <Download /> Download JSON
              </a>
            ) : (
              <span>
                <Download /> Download JSON
              </span>
            )}
          </Button>
          {!ready && <span className="text-sm text-muted-foreground">Choose a paper first.</span>}
        </div>
      </section>
    </div>
  );
}
