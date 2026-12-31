"use client";

import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookmarkCheck,
  Check,
  CloudOff,
  Eraser,
  Grid3x3,
  LoaderCircle,
  Timer,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { InlineMd } from "@/components/content/inline-md";
import { OptionButton, type OptionState } from "@/components/practice/option-button";
import { AiNote } from "@/components/legal/ai-note";
import { ExitTest } from "@/components/test/exit-test";
import { ReportQuestion } from "@/components/test/report-question";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, SheetContent } from "@/components/ui/dialog";
import { checkAttemptAnswer, saveAnswers, submitAttempt } from "@/lib/actions/tests";
import type { AttemptForRunner } from "@/lib/tests";
import { cn } from "@/lib/utils";

type Opt = "a" | "b" | "c" | "d";
type Answer = { selected: Opt | null; marked: boolean };
type SaveStatus = "idle" | "saving" | "saved" | "error";
type Section = AttemptForRunner["sections"][number];

const SAVE_DEBOUNCE_MS = 600;
const RETRY_MS = 3000;
/** Time spent is sent with saves; at least this often while a question is open. */
const TIME_FLUSH_MS = 20_000;
const AMBER_MS = 10 * 60_000;
const RED_MS = 2 * 60_000;
const LETTERS: Opt[] = ["a", "b", "c", "d"];

function formatClock(ms: number) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const sec = total % 60;
  const mm = String(m).padStart(h ? 2 : 1, "0");
  const ss = String(sec).padStart(2, "0");
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

// ── Palette: the five standard states ─────────────────────────────
type PaletteState = "not-visited" | "not-answered" | "answered" | "marked" | "answered-marked";

function paletteState(a: Answer | undefined): PaletteState {
  if (!a) return "not-visited";
  if (a.marked) return a.selected ? "answered-marked" : "marked";
  return a.selected ? "answered" : "not-answered";
}

const STATE_LABEL: Record<PaletteState, string> = {
  "not-visited": "Not visited",
  "not-answered": "Not answered",
  answered: "Answered",
  marked: "Marked for review",
  "answered-marked": "Answered & marked",
};

const stateClass: Record<PaletteState, string> = {
  "not-visited": "bg-card text-foreground",
  "not-answered": "border-danger/60 bg-danger-soft text-danger-soft-foreground",
  answered: "border-success bg-success text-white dark:text-background",
  marked: "border-review bg-review-soft text-review-soft-foreground",
  "answered-marked": "border-review bg-review-soft text-review-soft-foreground",
};

function StateSwatch({ state, className }: { state: PaletteState; className?: string }) {
  return (
    <span aria-hidden="true" className={cn("relative inline-block size-4 shrink-0 rounded border", stateClass[state], className)}>
      {state === "answered-marked" && <span className="absolute -top-1 -right-1 size-2.5 rounded-full border-2 border-card bg-success" />}
    </span>
  );
}

function Palette({
  data,
  answers,
  index,
  section,
  onSection,
  onJump,
}: {
  data: AttemptForRunner;
  answers: Record<string, Answer>;
  index: number;
  section: Section | null;
  onSection: (s: Section) => void;
  onJump: (i: number) => void;
}) {
  const range = section ? { start: section.start, end: section.end } : { start: 0, end: data.questions.length - 1 };
  const counts = useMemo(() => {
    const c: Record<PaletteState, number> = { "not-visited": 0, "not-answered": 0, answered: 0, marked: 0, "answered-marked": 0 };
    for (let i = range.start; i <= range.end; i++) c[paletteState(answers[data.questions[i].id])]++;
    return c;
  }, [answers, data.questions, range.start, range.end]);

  return (
    <div>
      {data.sectioned && (
        <div className="mb-3 flex flex-wrap gap-1" role="group" aria-label="Section">
          {data.sections.map((s) => (
            <Button
              key={s.id}
              type="button"
              size="sm"
              variant={section?.id === s.id ? "soft" : "ghost"}
              aria-pressed={section?.id === s.id}
              className="h-8 px-3"
              onClick={() => onSection(s)}
            >
              {s.name}
            </Button>
          ))}
        </div>
      )}
      <div className="grid grid-cols-6 gap-2 sm:grid-cols-5">
        {data.questions.slice(range.start, range.end + 1).map((q, k) => {
          const i = range.start + k;
          const st = paletteState(answers[q.id]);
          return (
            <button
              key={q.id}
              type="button"
              onClick={() => onJump(i)}
              aria-current={i === index ? "step" : undefined}
              aria-label={`Question ${i + 1}: ${STATE_LABEL[st]}`}
              className={cn(
                "relative flex aspect-square min-h-10 items-center justify-center rounded-lg border text-sm font-semibold tabular-nums transition-colors hover:brightness-95",
                stateClass[st],
                i === index && "ring-2 ring-foreground ring-offset-2 ring-offset-card",
              )}
            >
              {i + 1}
              {st === "answered-marked" && <span className="absolute -top-1 -right-1 size-3 rounded-full border-2 border-card bg-success" />}
            </button>
          );
        })}
      </div>
      <dl className="mt-4 space-y-1.5 text-sm">
        {(Object.keys(STATE_LABEL) as PaletteState[]).map((st) => (
          <div key={st} className="flex items-center gap-2">
            <StateSwatch state={st} />
            <dt className="text-muted-foreground">{STATE_LABEL[st]}</dt>
            <dd className="ml-auto font-semibold tabular-nums">{counts[st]}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function SaveIndicator({ status }: { status: SaveStatus }) {
  return (
    // Fixed width so the header never shifts as the status changes.
    <span
      className={cn(
        "inline-flex w-5 items-center gap-1 text-xs sm:w-28",
        status === "error" ? "text-danger-soft-foreground" : "text-muted-foreground",
      )}
      aria-live="polite"
      data-testid="save-status"
      data-status={status}
    >
      {status === "saving" && <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />}
      {status === "saved" && <Check className="size-4" aria-hidden="true" />}
      {status === "error" && <CloudOff className="size-4" aria-hidden="true" />}
      {status !== "idle" && (
        <span className="sr-only sm:not-sr-only">
          {status === "saving" ? "Saving…" : status === "saved" ? "Saved" : "Not saved, retrying"}
        </span>
      )}
    </span>
  );
}

export function TestRunner({
  data,
  initialExplanations = {},
}: {
  data: AttemptForRunner;
  initialExplanations?: Record<string, React.ReactNode>;
}) {
  const router = useRouter();
  const { questions, attemptId } = data;
  const total = questions.length;
  const practice = data.mode === "practice";

  const [answers, setAnswers] = useState<Record<string, Answer>>(() =>
    Object.fromEntries(Object.entries(data.answers).map(([k, v]) => [k, { selected: v.selected, marked: v.marked }])),
  );
  const [index, setIndex] = useState(() => {
    const firstOpen = questions.findIndex((q) => !data.answers[q.id]?.selected);
    return firstOpen === -1 ? 0 : firstOpen;
  });
  const [revealed, setRevealed] = useState<Record<string, Opt>>(data.revealed);
  const [explanations, setExplanations] = useState<Record<string, React.ReactNode>>(initialExplanations);
  const [checking, setChecking] = useState<string | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteSection, setPaletteSection] = useState<Section | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("idle");

  // ── Clock (server time is the source of truth) ───────────────────
  const skewMs = useMemo(() => new Date(data.serverNow).getTime() - Date.now(), [data.serverNow]);
  const expiresAt = useMemo(() => new Date(data.expiresAt).getTime(), [data.expiresAt]);
  const startedAt = useMemo(() => new Date(data.startedAt).getTime(), [data.startedAt]);
  const [now, setNow] = useState(() => Date.now() + skewMs);
  const remaining = expiresAt - now;

  // ── Autosave queue (answers + time per question) ─────────────────
  const dirty = useRef(new Map<string, Answer>());
  const seconds = useRef(new Map<string, number>());
  const flushTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inFlight = useRef(false);
  const submittingRef = useRef(false);
  const answersRef = useRef(answers);

  const takeSeconds = (qid: string) => {
    const n = Math.min(3600, Math.round(seconds.current.get(qid) ?? 0));
    seconds.current.delete(qid);
    return n;
  };
  const giveBackSeconds = (qid: string, n: number) => seconds.current.set(qid, (seconds.current.get(qid) ?? 0) + n);

  const submit = useCallback(
    async (reason: "manual" | "timeout") => {
      if (submittingRef.current) return;
      submittingRef.current = true;
      setSubmitting(true);
      if (flushTimer.current) clearTimeout(flushTimer.current);
      const ids = new Set([...dirty.current.keys(), ...seconds.current.keys()]);
      const pending = [...ids].map((questionId) => ({
        questionId,
        ...(dirty.current.get(questionId) ?? answersRef.current[questionId] ?? { selected: null, marked: false }),
        seconds: takeSeconds(questionId),
      }));
      dirty.current.clear();

      const res = await submitAttempt({ attemptId, answers: pending }).catch(() => null);
      if (res?.ok) {
        if (reason === "timeout") toast.info("Time's up! Your test has been submitted.");
        router.replace(res.url);
        return;
      }
      for (const p of pending) {
        if (!dirty.current.has(p.questionId)) dirty.current.set(p.questionId, { selected: p.selected, marked: p.marked });
        giveBackSeconds(p.questionId, p.seconds);
      }
      submittingRef.current = false;
      setSubmitting(false);
      toast.error(res?.error ?? "Couldn't reach the server. Check your connection and try again.");
    },
    [attemptId, router],
  );

  const flush = useCallback(async () => {
    if (inFlight.current || submittingRef.current || dirty.current.size === 0) return;
    inFlight.current = true;
    const batch = new Map(dirty.current);
    dirty.current.clear();
    const payload = [...batch.entries()].map(([questionId, a]) => ({ questionId, ...a, seconds: takeSeconds(questionId) }));
    setSaveStatus("saving");

    const res = await saveAnswers({ attemptId, answers: payload }).catch(() => ({ ok: false as const, reason: "error" as const }));
    inFlight.current = false;

    if (res.ok) {
      setSaveStatus(dirty.current.size ? "saving" : "saved");
      if (dirty.current.size) void flush();
      return;
    }
    if (res.reason === "expired") return void submit("timeout");
    if (res.reason === "submitted") return router.replace(`/results/${attemptId}`);
    if (res.reason === "auth") toast.error("Your session has expired. Please sign in again; your saved answers are kept.");
    for (const p of payload) {
      if (!dirty.current.has(p.questionId)) dirty.current.set(p.questionId, { selected: p.selected, marked: p.marked });
      giveBackSeconds(p.questionId, p.seconds);
    }
    setSaveStatus("error");
    flushTimer.current = setTimeout(() => void flush(), RETRY_MS);
  }, [attemptId, router, submit]);

  /** For leaving the test: true once everything is on the server. */
  const saveAll = useCallback(async () => {
    // A save already on its way finishes first, then anything newer goes. Gives up after about ten seconds.
    for (let i = 0; i < 40 && inFlight.current; i++) await new Promise((r) => setTimeout(r, 250));
    await flush();
    return !inFlight.current && dirty.current.size === 0;
  }, [flush]);

  const queueSave = useCallback(
    (questionId: string, a: Answer, delay = SAVE_DEBOUNCE_MS) => {
      dirty.current.set(questionId, a);
      setSaveStatus("saving");
      if (flushTimer.current) clearTimeout(flushTimer.current);
      flushTimer.current = setTimeout(() => void flush(), delay);
    },
    [flush],
  );

  const update = useCallback(
    (questionId: string, patch: Partial<Answer>) => {
      if (submittingRef.current) return;
      const prev: Answer | undefined = answersRef.current[questionId];
      const next: Answer = { selected: prev?.selected ?? null, marked: prev?.marked ?? false, ...patch };
      answersRef.current = { ...answersRef.current, [questionId]: next };
      setAnswers(answersRef.current);
      queueSave(questionId, next);
    },
    [queueSave],
  );

  const q = questions[index];
  const current = answers[q.id];
  const isRevealed = q.id in revealed;
  const section = data.sectioned ? (data.sections.find((s) => index >= s.start && index <= s.end) ?? null) : null;

  // Visiting a question records it ("Not answered" instead of "Not visited").
  useEffect(() => {
    if (!answersRef.current[q.id]) update(q.id, {});
    setPaletteSection(section);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q.id]);

  // Tick: clock, time on the current question, warnings, auto-submit at zero.
  const currentIdRef = useRef(q.id);
  useEffect(() => {
    currentIdRef.current = q.id;
  }, [q.id]);
  useEffect(() => {
    const warned = new Set<number>();
    let lastTimeFlush = Date.now();
    const id = setInterval(() => {
      const t = Date.now() + skewMs;
      setNow(t);
      if (document.visibilityState === "visible" && !submittingRef.current) {
        const qid = currentIdRef.current;
        seconds.current.set(qid, (seconds.current.get(qid) ?? 0) + 0.5);
        if (Date.now() - lastTimeFlush > TIME_FLUSH_MS) {
          lastTimeFlush = Date.now();
          const a = answersRef.current[qid] ?? { selected: null, marked: false };
          if (!dirty.current.has(qid)) queueSave(qid, a, 0);
        }
      }
      if (practice) return;
      const left = expiresAt - t;
      for (const mark of [AMBER_MS, RED_MS]) {
        if (left <= mark && left > mark - 2000 && !warned.has(mark)) {
          warned.add(mark);
          toast.warning(mark === RED_MS ? "2 minutes left" : "10 minutes left");
        }
      }
      if (left <= 0) void submit("timeout");
    }, 500);
    return () => clearInterval(id);
  }, [expiresAt, skewMs, submit, practice, queueSave]);

  // Warn before leaving with unsaved changes; save when the tab is hidden or the network returns.
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (dirty.current.size && !submittingRef.current) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    const onHide = () => {
      if (document.visibilityState === "hidden") {
        const qid = currentIdRef.current;
        if (!dirty.current.has(qid) && seconds.current.get(qid)) dirty.current.set(qid, answersRef.current[qid] ?? { selected: null, marked: false });
        void flush();
      }
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("online", flush);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("online", flush);
    };
  }, [flush]);

  const go = useCallback((i: number) => setIndex(Math.min(Math.max(i, 0), total - 1)), [total]);

  const choose = useCallback(
    async (key: Opt) => {
      if (submittingRef.current) return;
      if (!practice) return update(q.id, { selected: key });
      if (q.id in revealed || checking) return;
      // Practice: checking locks the answer and shows the explanation.
      const qid = q.id;
      setChecking(qid);
      update(qid, { selected: key });
      const res = await checkAttemptAnswer({ attemptId, questionId: qid, selected: key }).catch(() => null);
      setChecking(null);
      if (!res?.ok) return void toast.error(res?.error ?? "Couldn't check the answer. Try again.");
      setRevealed((r) => ({ ...r, [qid]: res.correct }));
      setExplanations((e) => ({ ...e, [qid]: res.explanation }));
      if (res.selected !== key) {
        answersRef.current = { ...answersRef.current, [qid]: { ...answersRef.current[qid], selected: res.selected } };
        setAnswers(answersRef.current);
      }
    },
    [practice, update, q.id, revealed, checking, attemptId],
  );

  const saveAndNext = useCallback(() => {
    void flush();
    if (index < total - 1) go(index + 1);
    else setConfirmOpen(true);
  }, [flush, index, total, go]);

  // Keyboard: 1–4 (or A–D) select, N next, P previous, M mark; arrows move too.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (confirmOpen || paletteOpen || e.metaKey || e.ctrlKey || e.altKey) return;
      if ((e.target as HTMLElement).closest("input, textarea, select, [contenteditable], [role=dialog]")) return;
      const k = e.key.toLowerCase();
      const pos: Record<string, number> = { "1": 0, "2": 1, "3": 2, "4": 3, a: 0, b: 1, c: 2, d: 3 };
      if (k in pos) {
        const o = q.options[pos[k]];
        if (o) void choose(o.key);
      } else if (k === "n" || e.key === "ArrowRight") go(index + 1);
      else if (k === "p" || e.key === "ArrowLeft") go(index - 1);
      else if (k === "m") update(q.id, { marked: !current?.marked });
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [confirmOpen, paletteOpen, q, current?.marked, index, go, update, choose]);

  const counts = useMemo(() => {
    let answered = 0;
    let marked = 0;
    let visited = 0;
    for (const qq of questions) {
      const a = answers[qq.id];
      if (a) visited++;
      if (a?.selected) answered++;
      if (a?.marked) marked++;
    }
    return { answered, marked, unanswered: total - answered, notVisited: total - visited };
  }, [answers, questions, total]);

  const sectionAnswered = (s: Section) => {
    let n = 0;
    for (let i = s.start; i <= s.end; i++) if (answers[questions[i].id]?.selected) n++;
    return n;
  };

  const amber = !practice && remaining <= AMBER_MS;
  const red = !practice && remaining <= RED_MS;
  const clock = practice ? formatClock(now - startedAt) : formatClock(remaining);
  const displayIndex = (key: Opt) => q.options.findIndex((o) => o.key === key);

  function optionState(key: Opt): OptionState {
    if (isRevealed) {
      if (key === revealed[q.id]) return "correct";
      if (key === current?.selected) return "wrong";
      return "dimmed";
    }
    return current?.selected === key ? "selected" : "idle";
  }

  return (
    <div className="flex min-h-dvh flex-col bg-subtle">
      <header className="sticky top-0 z-30 border-b bg-background/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-2 px-3 sm:h-16 sm:gap-3 sm:px-6">
          <ExitTest href={`/tests/${data.testId}`} save={saveAll} timeLeft={practice ? null : clock} disabled={submitting} />
          {/* The narrowest phones have no room for the title beside the buttons. */}
          <h1 className="min-w-0 flex-1 truncate text-sm font-medium sm:text-base">
            <span className="max-[24.99rem]:sr-only">{data.title}</span>
            {practice && (
              <Badge variant="primary" className="ml-2 align-middle">
                Practice
              </Badge>
            )}
          </h1>
          <SaveIndicator status={saveStatus} />
          <div
            role="timer"
            aria-live={red ? "assertive" : "off"}
            aria-label={practice ? `Time spent ${clock}` : `Time left ${clock}`}
            className={cn(
              "inline-flex h-9 min-w-[5.5rem] items-center justify-center gap-1.5 rounded-lg border px-2.5 font-mono text-sm font-semibold tabular-nums",
              red
                ? "border-danger bg-danger-soft text-danger-soft-foreground"
                : amber
                  ? "border-warning-soft-foreground/40 bg-warning-soft text-warning-soft-foreground"
                  : "bg-card",
            )}
          >
            <Timer className="size-4" aria-hidden="true" />
            {clock}
          </div>
          <Button variant="outline" size="icon-sm" className="lg:hidden" onClick={() => setPaletteOpen(true)} aria-label="Question palette">
            <Grid3x3 />
          </Button>
          <Button size="sm" onClick={() => setConfirmOpen(true)} disabled={submitting}>
            Submit
          </Button>
        </div>
        {data.sectioned && (
          <nav aria-label="Sections" className="mx-auto max-w-6xl overflow-x-auto px-3 sm:px-6">
            <ul className="flex gap-1 pb-2">
              {data.sections.map((s) => {
                const active = section?.id === s.id;
                return (
                  <li key={s.id}>
                    <button
                      type="button"
                      onClick={() => go(s.start)}
                      aria-current={active ? "true" : undefined}
                      className={cn(
                        "inline-flex h-8 items-center gap-2 rounded-full px-3 text-sm whitespace-nowrap transition-colors",
                        active ? "bg-foreground text-background" : "text-muted-foreground hover:bg-muted hover:text-foreground",
                      )}
                    >
                      {s.name}
                      <span className={cn("tabular-nums text-xs", active ? "opacity-80" : "")}>
                        {sectionAnswered(s)}/{s.end - s.start + 1}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </nav>
        )}
      </header>

      <div className="mx-auto grid w-full max-w-6xl flex-1 grid-cols-[minmax(0,1fr)] gap-6 px-3 py-4 sm:px-6 sm:py-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <main id="main" className="min-w-0">
          <div className="rounded-2xl border bg-card">
            <div className="flex items-center justify-between gap-2 border-b px-4 py-3 sm:px-6">
              <p className="text-sm font-medium">
                Question {index + 1} <span className="text-muted-foreground">of {total}</span>
                {section && <span className="hidden text-muted-foreground sm:inline"> · {section.name}</span>}
              </p>
              <p className="text-xs text-muted-foreground">
                +{data.marksPerQuestion}
                {data.negativeMark > 0 ? ` / −${data.negativeMark}` : ""}
              </p>
            </div>
            <fieldset className="p-4 sm:p-6">
              <legend className="sr-only">
                Question {index + 1} of {total}
              </legend>
              {q.isOutdated && q.pyqYear && (
                <p className="mb-3 flex items-start gap-2 rounded-lg bg-warning-soft px-3 py-2 text-sm text-warning-soft-foreground">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  Current affairs from {q.pyqYear}: the answer may have changed.
                </p>
              )}
              <p className="mb-5 text-[1.0625rem] leading-relaxed font-medium sm:text-lg">
                <InlineMd text={q.text} />
              </p>
              <div className="grid grid-cols-[minmax(0,1fr)] gap-2.5">
                {q.options.map((o, i) => (
                  <OptionButton
                    key={o.key}
                    letter={LETTERS[i]}
                    text={o.text}
                    state={optionState(o.key)}
                    disabled={submitting || isRevealed || checking === q.id}
                    onClick={() => void choose(o.key)}
                  />
                ))}
              </div>
              {practice && isRevealed && (
                <div
                  className={cn(
                    "mt-4 rounded-xl p-4 text-[0.9375rem]",
                    current?.selected === revealed[q.id] ? "bg-success-soft text-success-soft-foreground" : "bg-danger-soft text-danger-soft-foreground",
                  )}
                  role="status"
                >
                  <p className="font-semibold">
                    {current?.selected === revealed[q.id]
                      ? "Correct!"
                      : `Not quite. The answer is ${LETTERS[displayIndex(revealed[q.id])]?.toUpperCase()}.`}
                  </p>
                  {explanations[q.id] && <div className="mt-2 text-foreground">{explanations[q.id]}</div>}
                </div>
              )}
              {practice && isRevealed && <AiNote about="answers" className="mt-3" />}
              {practice && !isRevealed && <p className="mt-3 text-sm text-muted-foreground">Choose an option to check it.</p>}
              <ReportQuestion questionId={q.id} attemptId={attemptId} className="mt-5" />
            </fieldset>
          </div>
          <p className="mt-3 hidden text-center text-xs text-muted-foreground lg:block">
            Keys: <kbd>1</kbd>–<kbd>4</kbd> choose · <kbd>N</kbd> next · <kbd>P</kbd> previous · <kbd>M</kbd> mark for review
          </p>
        </main>

        <aside className="hidden lg:block">
          <div className="sticky top-28 rounded-2xl border bg-card p-4">
            <p className="mb-3 text-sm font-semibold">Questions</p>
            <Palette data={data} answers={answers} index={index} section={paletteSection} onSection={setPaletteSection} onJump={go} />
          </div>
        </aside>
      </div>

      <div className="sticky bottom-0 z-20 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
        <div className="mx-auto grid max-w-6xl grid-cols-4 gap-2 px-3 py-3 sm:flex sm:px-6">
          <Button variant="outline" onClick={() => go(index - 1)} disabled={index === 0} className="px-2 sm:px-5">
            <ArrowLeft /> <span className="sr-only sm:not-sr-only">Previous</span>
          </Button>
          <Button
            variant="outline"
            onClick={() => update(q.id, { marked: !current?.marked })}
            aria-pressed={Boolean(current?.marked)}
            className={cn("px-2 sm:px-5", current?.marked && "border-review bg-review-soft text-review-soft-foreground hover:bg-review-soft/80")}
          >
            {current?.marked ? <BookmarkCheck /> : <Bookmark />}
            <span className="sr-only sm:not-sr-only">{current?.marked ? "Marked" : "Mark for review"}</span>
            <span className="text-xs sm:hidden" aria-hidden="true">Mark</span>
          </Button>
          <Button
            variant="ghost"
            onClick={() => update(q.id, { selected: null })}
            disabled={!current?.selected || isRevealed}
            className="px-2 sm:px-5"
          >
            <Eraser /> <span className="text-xs sm:text-sm">Clear</span>
          </Button>
          <Button onClick={saveAndNext} className="px-2 sm:ml-auto sm:px-8">
            <span className="text-xs sm:text-sm">{index < total - 1 ? "Save & Next" : "Finish"}</span>
            <ArrowRight className="hidden sm:block" />
          </Button>
        </div>
      </div>

      <Dialog open={paletteOpen} onOpenChange={setPaletteOpen}>
        <SheetContent title="Questions" aria-describedby={undefined}>
          <Palette
            data={data}
            answers={answers}
            index={index}
            section={paletteSection}
            onSection={setPaletteSection}
            onJump={(i) => {
              go(i);
              setPaletteOpen(false);
            }}
          />
        </SheetContent>
      </Dialog>

      <Dialog open={confirmOpen} onOpenChange={(o) => !submitting && setConfirmOpen(o)}>
        <DialogContent>
          <DialogTitle>Submit test?</DialogTitle>
          <DialogDescription>
            {practice ? "You can't change answers after submitting." : `You have ${formatClock(remaining)} left. You can't change answers after submitting.`}
          </DialogDescription>
          <dl className="grid grid-cols-2 gap-2 text-center sm:grid-cols-4">
            <div className="rounded-xl bg-success-soft p-3 text-success-soft-foreground">
              <dd className="text-2xl font-semibold tabular-nums">{counts.answered}</dd>
              <dt className="text-xs">Answered</dt>
            </div>
            <div className="rounded-xl bg-muted p-3">
              <dd className="text-2xl font-semibold tabular-nums">{counts.unanswered - counts.notVisited}</dd>
              <dt className="text-xs text-muted-foreground">Not answered</dt>
            </div>
            <div className="rounded-xl bg-muted p-3">
              <dd className="text-2xl font-semibold tabular-nums">{counts.notVisited}</dd>
              <dt className="text-xs text-muted-foreground">Not visited</dt>
            </div>
            <div className="rounded-xl bg-review-soft p-3 text-review-soft-foreground">
              <dd className="text-2xl font-semibold tabular-nums">{counts.marked}</dd>
              <dt className="text-xs">For review</dt>
            </div>
          </dl>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="outline" onClick={() => setConfirmOpen(false)} disabled={submitting}>
              Keep working
            </Button>
            <Button onClick={() => void submit("manual")} disabled={submitting}>
              {submitting && <LoaderCircle className="animate-spin" />}
              {submitting ? "Submitting…" : "Submit test"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
