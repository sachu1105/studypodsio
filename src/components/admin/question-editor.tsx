"use client";

import { AlertTriangle, LoaderCircle } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { textareaClass } from "@/components/admin/form";
import { LAST_TOPIC_KEY, TopicCombobox, type TopicChoice } from "@/components/admin/topic-combobox";
import { InlineMd } from "@/components/content/inline-md";
import { OptionButton } from "@/components/practice/option-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import type { Question } from "@/db/schema";
import { findSimilarQuestions, saveQuestionV2, type SimilarQuestion } from "@/lib/actions/admin/questions";
import { cn } from "@/lib/utils";

type Letter = "a" | "b" | "c" | "d";
const LETTERS: Letter[] = ["a", "b", "c", "d"];
const LAST_PAPER_KEY = "studypods.admin.lastPaper";

type Draft = {
  topicId: string;
  questionText: string;
  options: [string, string, string, string];
  correctOption: Letter | "";
  explanationMd: string;
  difficulty: "" | "easy" | "medium" | "hard";
  isImportant: boolean;
  pyqPaperId: string;
  pyqQuestionNo: string;
  pyqYear: string;
  isOutdated: boolean;
  isVerified: boolean;
  isPublished: boolean;
};

function draftFrom(q?: Question, topicId = ""): Draft {
  return {
    topicId: q?.topicId ?? topicId,
    questionText: q?.questionText ?? "",
    options: [q?.optionA ?? "", q?.optionB ?? "", q?.optionC ?? "", q?.optionD ?? ""],
    correctOption: q?.correctOption ?? "",
    explanationMd: q?.explanationMd ?? "",
    difficulty: q?.difficulty ?? "",
    isImportant: q?.isImportant ?? false,
    pyqPaperId: q?.pyqPaperId ?? "",
    pyqQuestionNo: q?.pyqQuestionNo ? String(q.pyqQuestionNo) : "",
    pyqYear: q?.pyqYear && !q.pyqPaperId ? String(q.pyqYear) : "",
    isOutdated: q?.isOutdated ?? false,
    isVerified: q?.isVerified ?? true,
    isPublished: q?.isPublished ?? true,
  };
}

function FieldError({ id, error }: { id: string; error?: string }) {
  if (!error) return null;
  return (
    <p id={id} className="mt-1 text-sm text-danger-soft-foreground" role="alert">
      {error}
    </p>
  );
}

export function QuestionEditor({
  question,
  topics,
  papers,
  defaultTopicId,
  defaultPaperId,
  defaultQuestionNo,
  returnTo = "/admin/questions",
}: {
  question?: Question;
  topics: TopicChoice[];
  papers: { value: string; label: string; year: number }[];
  defaultTopicId?: string;
  defaultPaperId?: string;
  defaultQuestionNo?: number;
  returnTo?: string;
}) {
  const router = useRouter();
  const uid = useId();
  const editing = Boolean(question);
  const [d, setD] = useState<Draft>(() => ({
    ...draftFrom(question, defaultTopicId),
    ...(defaultPaperId && !question ? { pyqPaperId: defaultPaperId, pyqQuestionNo: defaultQuestionNo ? String(defaultQuestionNo) : "" } : {}),
  }));
  const [subjectId, setSubjectId] = useState(() => topics.find((t) => t.id === d.topicId)?.subjectId ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<"save" | "next" | null>(null);
  const [similar, setSimilar] = useState<SimilarQuestion[]>([]);
  const [added, setAdded] = useState(0);
  const questionRef = useRef<HTMLTextAreaElement>(null);
  const formRef = useRef<HTMLFormElement>(null);

  // Remember the last topic and paper for the next new question.
  useEffect(() => {
    if (editing || defaultTopicId) return;
    const t = localStorage.getItem(LAST_TOPIC_KEY);
    const p = localStorage.getItem(LAST_PAPER_KEY);
    const topic = topics.find((x) => x.id === t);
    setD((prev) => ({
      ...prev,
      topicId: topic ? topic.id : prev.topicId,
      pyqPaperId: defaultPaperId ?? (p && papers.some((x) => x.value === p) ? p : prev.pyqPaperId),
    }));
    if (topic) setSubjectId(topic.subjectId);
  }, [editing, defaultTopicId, defaultPaperId, topics, papers]);

  // Possible duplicates, checked as the question is typed.
  useEffect(() => {
    if (!d.topicId || d.questionText.trim().length < 12) {
      setSimilar([]);
      return;
    }
    const handle = setTimeout(() => {
      findSimilarQuestions({ topicId: d.topicId, text: d.questionText, excludeId: question?.id ?? null })
        .then(setSimilar)
        .catch(() => setSimilar([]));
    }, 600);
    return () => clearTimeout(handle);
  }, [d.topicId, d.questionText, question?.id]);

  const subjects = useMemo(() => {
    const seen = new Map<string, string>();
    for (const t of topics) if (!seen.has(t.subjectId)) seen.set(t.subjectId, t.subjectName);
    return [...seen].map(([value, label]) => ({ value, label }));
  }, [topics]);
  const subjectTopics = subjectId ? topics.filter((t) => t.subjectId === subjectId) : topics;
  const paper = papers.find((p) => p.value === d.pyqPaperId);

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => {
    setD((prev) => ({ ...prev, [k]: v }));
    if (errors[k as string]) setErrors(({ [k as string]: _, ...rest }) => rest);
  };
  const setOption = (i: number, v: string) => {
    setD((prev) => {
      const options = [...prev.options] as Draft["options"];
      options[i] = v;
      return { ...prev, options };
    });
    const key = `option${"ABCD"[i]}`;
    if (errors[key]) setErrors(({ [key]: _, ...rest }) => rest);
  };

  async function save(next: boolean) {
    setBusy(next ? "next" : "save");
    try {
      const res = await saveQuestionV2({
        id: question?.id ?? null,
        topicId: d.topicId,
        questionText: d.questionText,
        optionA: d.options[0],
        optionB: d.options[1],
        optionC: d.options[2],
        optionD: d.options[3],
        correctOption: d.correctOption as Letter,
        explanationMd: d.explanationMd,
        difficulty: d.difficulty || null,
        isImportant: d.isImportant,
        source: question?.source === "ai" ? "ai" : "manual",
        pyqPaperId: d.pyqPaperId || null,
        pyqQuestionNo: d.pyqPaperId && d.pyqQuestionNo ? Number(d.pyqQuestionNo) : null,
        pyqYear: !d.pyqPaperId && d.pyqYear ? Number(d.pyqYear) : null,
        isOutdated: d.isOutdated,
        isVerified: d.isVerified,
        isPublished: d.isPublished,
      });
      if (!res.ok) {
        setErrors(res.errors ?? {});
        toast.error(res.message ?? "Please fix the highlighted fields.");
        const first = Object.keys(res.errors ?? {})[0];
        if (first) formRef.current?.querySelector<HTMLElement>(`[data-field="${first}"]`)?.focus();
        return;
      }
      toast.success(res.message);
      localStorage.setItem(LAST_TOPIC_KEY, d.topicId);
      if (d.pyqPaperId) localStorage.setItem(LAST_PAPER_KEY, d.pyqPaperId);
      else localStorage.removeItem(LAST_PAPER_KEY);
      if (editing) {
        router.refresh();
      } else if (next) {
        // Keep subject, topic, paper and the flags; clear the question itself.
        setD((prev) => ({
          ...draftFrom(undefined, prev.topicId),
          difficulty: prev.difficulty,
          isImportant: prev.isImportant,
          isVerified: prev.isVerified,
          isPublished: prev.isPublished,
          pyqPaperId: prev.pyqPaperId,
          pyqQuestionNo: prev.pyqPaperId && prev.pyqQuestionNo ? String(Number(prev.pyqQuestionNo) + 1) : "",
          pyqYear: prev.pyqYear,
        }));
        setSimilar([]);
        setErrors({});
        setAdded((n) => n + 1);
        questionRef.current?.focus();
      } else {
        router.push(returnTo);
      }
    } catch {
      toast.error("Could not save. Check your connection and try again.");
    } finally {
      setBusy(null);
    }
  }

  const err = (k: string) => errors[k];
  const described = (k: string) => (errors[k] ? `${uid}-${k}-error` : undefined);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
      <form
        ref={formRef}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void save(!editing);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && !busy) {
            e.preventDefault();
            void save(!editing);
          }
        }}
        className="space-y-5 rounded-xl border bg-card p-4 sm:p-5"
      >
        {err("form") && (
          <p className="rounded-lg bg-danger-soft p-3 text-sm text-danger-soft-foreground" role="alert">
            {err("form")}
          </p>
        )}
        {question?.source === "ai" && (
          <p className="rounded-lg bg-review-soft p-3 text-sm text-review-soft-foreground">
            Prepared by AI. Check the facts and the answer before marking it verified.
          </p>
        )}

        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <div>
            <Label htmlFor={`${uid}-subject`}>Subject</Label>
            <Select
              id={`${uid}-subject`}
              className="mt-1.5"
              value={subjectId}
              emptyLabel="All subjects"
              onValueChange={(v) => {
                setSubjectId(v);
                if (v && topics.find((t) => t.id === d.topicId)?.subjectId !== v) set("topicId", "");
              }}
              options={subjects}
            />
          </div>
          <div data-field="topicId" tabIndex={-1}>
            <Label htmlFor={`${uid}-topic`}>Topic</Label>
            <TopicCombobox
              id={`${uid}-topic`}
              className="mt-1.5"
              topics={subjectTopics}
              value={d.topicId || null}
              invalid={Boolean(err("topicId"))}
              aria-describedby={described("topicId")}
              onChange={(t) => {
                set("topicId", t.id);
                setSubjectId(t.subjectId);
              }}
            />
            <FieldError id={`${uid}-topicId-error`} error={err("topicId")} />
          </div>
        </div>

        <div>
          <Label htmlFor={`${uid}-q`}>Question</Label>
          <textarea
            id={`${uid}-q`}
            ref={questionRef}
            data-field="questionText"
            value={d.questionText}
            onChange={(e) => set("questionText", e.target.value)}
            rows={4}
            lang="ml-IN en-IN"
            aria-invalid={Boolean(err("questionText")) || undefined}
            aria-describedby={described("questionText") ?? `${uid}-q-hint`}
            className={cn(textareaClass, "mt-1.5")}
            autoFocus={!editing}
          />
          {err("questionText") ? (
            <FieldError id={`${uid}-questionText-error`} error={err("questionText")} />
          ) : (
            <p id={`${uid}-q-hint`} className="mt-1 text-sm text-muted-foreground">
              **bold**, *italic*; line breaks are kept, so a Malayalam version can go on the next line.
            </p>
          )}
          {similar.length > 0 && (
            <div className="mt-2 rounded-lg bg-warning-soft p-3 text-sm text-warning-soft-foreground" role="status">
              <p className="flex items-center gap-1.5 font-medium">
                <AlertTriangle className="size-4" aria-hidden="true" />
                {similar.some((x) => x.exact) ? "This question already exists" : "Similar questions already exist"}
              </p>
              <ul className="mt-1 space-y-1">
                {similar.map((x) => (
                  <li key={x.id}>
                    <Link href={`/admin/questions/${x.id}`} target="_blank" className="underline underline-offset-2">
                      <span className="line-clamp-1">{x.text}</span>
                    </Link>
                    <span className="text-xs">
                      {x.topic} · {Math.round(x.score * 100)}% match
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <fieldset>
          <legend className="text-sm font-medium">Options</legend>
          <div className="mt-1.5 grid grid-cols-[minmax(0,1fr)] gap-3 md:grid-cols-2">
            {LETTERS.map((l, i) => {
              const key = `option${l.toUpperCase()}`;
              return (
                <div key={l}>
                  <div className="flex items-center gap-2">
                    <span className="flex size-7 shrink-0 items-center justify-center rounded-full border text-sm font-semibold uppercase" aria-hidden="true">
                      {l}
                    </span>
                    <Input
                      aria-label={`Option ${l.toUpperCase()}`}
                      data-field={key}
                      value={d.options[i]}
                      onChange={(e) => setOption(i, e.target.value)}
                      aria-invalid={Boolean(err(key)) || undefined}
                      aria-describedby={described(key)}
                    />
                  </div>
                  <FieldError id={`${uid}-${key}-error`} error={err(key)} />
                </div>
              );
            })}
          </div>
        </fieldset>

        <fieldset data-field="correctOption" tabIndex={-1}>
          <legend className="text-sm font-medium">Correct answer</legend>
          <div className="mt-1.5 grid grid-cols-4 gap-2" role="radiogroup" aria-describedby={described("correctOption")}>
            {LETTERS.map((l) => (
              <label
                key={l}
                className={cn(
                  "flex h-14 cursor-pointer items-center justify-center gap-2 rounded-xl border text-lg font-semibold uppercase transition-colors",
                  "focus-within:ring-3 focus-within:ring-ring/30",
                  d.correctOption === l ? "border-success bg-success-soft text-success-soft-foreground ring-1 ring-success" : "hover:bg-subtle",
                )}
              >
                <input
                  type="radio"
                  name={`${uid}-correct`}
                  value={l}
                  checked={d.correctOption === l}
                  onChange={() => set("correctOption", l)}
                  className="sr-only"
                />
                {l}
                <span className="sr-only"> is correct</span>
              </label>
            ))}
          </div>
          <FieldError id={`${uid}-correctOption-error`} error={err("correctOption")} />
        </fieldset>

        <div>
          <Label htmlFor={`${uid}-exp`}>Explanation</Label>
          <textarea
            id={`${uid}-exp`}
            value={d.explanationMd}
            onChange={(e) => set("explanationMd", e.target.value)}
            rows={3}
            className={cn(textareaClass, "mt-1.5")}
          />
          <p className="mt-1 text-sm text-muted-foreground">Markdown. Shown after answering in practice and in results.</p>
        </div>

        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2">
          <div>
            <span className="text-sm font-medium" id={`${uid}-diff`}>Difficulty</span>
            <div className="mt-1.5 flex gap-1" role="radiogroup" aria-labelledby={`${uid}-diff`}>
              {(["", "easy", "medium", "hard"] as const).map((v) => (
                <Button
                  key={v || "none"}
                  type="button"
                  size="sm"
                  role="radio"
                  aria-checked={d.difficulty === v}
                  variant={d.difficulty === v ? "soft" : "ghost"}
                  onClick={() => set("difficulty", v)}
                >
                  {v ? v[0].toUpperCase() + v.slice(1) : "Not set"}
                </Button>
              ))}
            </div>
          </div>
          <label className="flex items-start gap-3 self-end">
            <input
              type="checkbox"
              checked={d.isImportant}
              onChange={(e) => set("isImportant", e.target.checked)}
              className="mt-0.5 size-5 shrink-0 rounded accent-[var(--primary)]"
            />
            <span>
              <span className="block text-sm font-medium">Important</span>
              <span className="block text-sm text-muted-foreground">Shown first in the topic&apos;s quick check.</span>
            </span>
          </label>
        </div>

        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 rounded-lg bg-subtle p-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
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
            <FieldError id={`${uid}-pyqPaperId-error`} error={err("pyqPaperId")} />
          </div>
          {d.pyqPaperId ? (
            <div>
              <Label htmlFor={`${uid}-no`}>Question no.</Label>
              <Input
                id={`${uid}-no`}
                data-field="pyqQuestionNo"
                className="mt-1.5"
                inputMode="numeric"
                value={d.pyqQuestionNo}
                onChange={(e) => set("pyqQuestionNo", e.target.value.replace(/\D/g, ""))}
                aria-invalid={Boolean(err("pyqQuestionNo")) || undefined}
                aria-describedby={described("pyqQuestionNo")}
              />
              <FieldError id={`${uid}-pyqQuestionNo-error`} error={err("pyqQuestionNo")} />
            </div>
          ) : (
            <div>
              <Label htmlFor={`${uid}-year`}>Asked in year</Label>
              <Input
                id={`${uid}-year`}
                data-field="pyqYear"
                className="mt-1.5"
                inputMode="numeric"
                placeholder="Optional"
                value={d.pyqYear}
                onChange={(e) => set("pyqYear", e.target.value.replace(/\D/g, "").slice(0, 4))}
                aria-invalid={Boolean(err("pyqYear")) || undefined}
                aria-describedby={described("pyqYear")}
              />
              <FieldError id={`${uid}-pyqYear-error`} error={err("pyqYear")} />
            </div>
          )}
          {(d.pyqPaperId || d.pyqYear) && (
            <label className="flex items-start gap-3 sm:col-span-2">
              <input
                type="checkbox"
                checked={d.isOutdated}
                onChange={(e) => set("isOutdated", e.target.checked)}
                className="mt-0.5 size-5 shrink-0 rounded accent-[var(--primary)]"
              />
              <span>
                <span className="block text-sm font-medium">Answer may be outdated</span>
                <span className="block text-sm text-muted-foreground">Old current-affairs question; students see a warning.</span>
              </span>
            </label>
          )}
        </div>

        <div className="flex flex-wrap gap-6">
          {(
            [
              ["isVerified", "Verified", "Checked by a person. Needed for practice and tests."],
              ["isPublished", "Published", "Visible to students."],
            ] as const
          ).map(([k, label, hint]) => (
            <label key={k} className="flex items-start gap-3">
              <input
                type="checkbox"
                checked={d[k]}
                onChange={(e) => set(k, e.target.checked)}
                className="mt-0.5 size-5 shrink-0 rounded accent-[var(--primary)]"
              />
              <span>
                <span className="block text-sm font-medium">{label}</span>
                <span className="block text-sm text-muted-foreground">{hint}</span>
              </span>
            </label>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t pt-4">
          {editing ? (
            <Button type="submit" disabled={busy !== null}>
              {busy && <LoaderCircle className="animate-spin" />} Save changes
            </Button>
          ) : (
            <>
              <Button type="submit" disabled={busy !== null}>
                {busy === "next" && <LoaderCircle className="animate-spin" />} Save &amp; add next
              </Button>
              <Button type="button" variant="outline" disabled={busy !== null} onClick={() => void save(false)}>
                {busy === "save" && <LoaderCircle className="animate-spin" />} Save &amp; close
              </Button>
            </>
          )}
          <span className="text-sm text-muted-foreground">
            <kbd className="rounded border px-1 font-mono text-xs">Ctrl</kbd>+<kbd className="rounded border px-1 font-mono text-xs">Enter</kbd>{" "}
            {editing ? "saves" : "saves and starts the next"}
          </span>
          {added > 0 && (
            <Badge variant="success" className="ml-auto">
              {added} added this session
            </Badge>
          )}
        </div>
      </form>

      <aside aria-label="Preview" className="xl:sticky xl:top-20 xl:self-start">
        <p className="mb-2 text-sm font-medium text-muted-foreground">Preview: what students see</p>
        <div className="rounded-xl border bg-background p-4">
          <div className="mb-2 flex flex-wrap gap-1.5">
            {paper && <Badge variant="primary">PYQ {paper.year}{d.pyqQuestionNo ? ` · Q${d.pyqQuestionNo}` : ""}</Badge>}
            {!paper && d.pyqYear.length === 4 && <Badge variant="primary">PYQ {d.pyqYear}</Badge>}
            {d.isImportant && <Badge variant="warning">Important</Badge>}
            {d.difficulty && <Badge>{d.difficulty}</Badge>}
          </div>
          {d.isOutdated && (paper || d.pyqYear) && (
            <p className="mb-2 rounded-lg bg-warning-soft px-3 py-2 text-xs text-warning-soft-foreground">
              Current affairs from {paper?.year ?? d.pyqYear}: the answer may have changed.
            </p>
          )}
          <p className="leading-relaxed font-medium">
            {d.questionText.trim() ? <InlineMd text={d.questionText} /> : <span className="text-muted-foreground">Your question appears here.</span>}
          </p>
          <div className="mt-3 space-y-2">
            {LETTERS.map((l, i) => (
              <OptionButton
                key={l}
                letter={l}
                text={d.options[i] || "…"}
                state={d.correctOption === l ? "correct" : d.correctOption ? "dimmed" : "idle"}
                disabled
              />
            ))}
          </div>
          {d.explanationMd.trim() && (
            <div className="mt-3 rounded-lg bg-muted p-3 text-sm">
              <p className="font-medium">Explanation</p>
              <p className="mt-1 text-muted-foreground">
                <InlineMd text={d.explanationMd} />
              </p>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
