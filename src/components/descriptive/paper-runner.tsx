"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Grid3x3, Timer } from "lucide-react";
import { toast } from "sonner";
import { ExitTest } from "@/components/test/exit-test";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, SheetContent } from "@/components/ui/dialog";
import { saveDescriptivePaper, submitDescriptivePaper } from "@/lib/actions/descriptive";
import { cn, countWords } from "@/lib/utils";
import { SaveStatus } from "./answer-editor";
import { AnswerBox, formatClock, lengthBand, WordMeter } from "./writing";

type Status = "idle" | "saving" | "saved" | "offline" | "error";

export type PaperRunnerQuestion = {
  id: string;
  no: number;
  marks: number;
  wordLimit: number | null;
  typeTitle: string;
  prompt: React.ReactNode;
  instructions: React.ReactNode | null;
  passage: React.ReactNode | null;
};

const SAVE_DEBOUNCE_MS = 2000;
const RETRY_MS = 8000;
const AMBER_MS = 10 * 60_000;
const RED_MS = 2 * 60_000;

type LocalBoxes = Record<string, { text: string; at: number }>;

function readLocal(key: string): LocalBoxes {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "{}") as LocalBoxes;
  } catch {
    return {};
  }
}
function writeLocal(key: string, v: LocalBoxes) {
  try {
    if (Object.keys(v).length) localStorage.setItem(key, JSON.stringify(v));
    else localStorage.removeItem(key);
  } catch {
    /* ignore */
  }
}

export function PaperRunner({
  attemptId,
  exitHref,
  title,
  expiresAt,
  serverNow,
  questions,
  initial,
}: {
  attemptId: string;
  /** Where Exit leads: the paper's own page, which offers to resume. */
  exitHref: string;
  title: string;
  expiresAt: string;
  serverNow: string;
  questions: PaperRunnerQuestion[];
  initial: Record<string, string>;
}) {
  const router = useRouter();
  const storageKey = `studypods.desc.paper.${attemptId}`;
  const [texts, setTexts] = useState<Record<string, string>>(initial);
  const [index, setIndex] = useState(0);
  const [status, setStatus] = useState<Status>("idle");
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const skew = useMemo(() => Date.parse(serverNow) - Date.now(), [serverNow]);
  const deadline = useMemo(() => Date.parse(expiresAt), [expiresAt]);
  const [now, setNow] = useState(() => Date.now() + skew);
  const remaining = deadline - now;

  const textsRef = useRef(texts);
  const dirty = useRef(new Set<string>());
  const seconds = useRef(new Map<string, number>());
  const inFlight = useRef(false);
  const submittingRef = useRef(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const q = questions[index];
  const currentId = useRef(q.id);
  useEffect(() => {
    currentId.current = q.id;
  }, [q.id]);

  const takeBatch = () => {
    const ids = new Set([...dirty.current, ...[...seconds.current.entries()].filter(([, n]) => n >= 1).map(([id]) => id)]);
    dirty.current.clear();
    return [...ids].map((questionId) => {
      const secs = Math.min(3600, Math.round(seconds.current.get(questionId) ?? 0));
      seconds.current.delete(questionId);
      return { questionId, text: textsRef.current[questionId] ?? "", seconds: secs };
    });
  };
  const giveBack = (batch: { questionId: string; seconds: number }[]) => {
    for (const b of batch) {
      dirty.current.add(b.questionId);
      seconds.current.set(b.questionId, (seconds.current.get(b.questionId) ?? 0) + b.seconds);
    }
  };

  const submit = useCallback(
    async (reason: "manual" | "timeout") => {
      if (submittingRef.current) return;
      submittingRef.current = true;
      setSubmitting(true);
      if (saveTimer.current) clearTimeout(saveTimer.current);
      const batch = takeBatch();
      const res = await submitDescriptivePaper({ attemptId, answers: batch }).catch(() => null);
      if (res?.ok) {
        writeLocal(storageKey, {});
        if (reason === "timeout") toast.info("Time's up! Your answers have been submitted.");
        router.replace(res.url);
        return;
      }
      giveBack(batch);
      submittingRef.current = false;
      setSubmitting(false);
      toast.error(res?.error ?? "Couldn't reach the server. Your answers are kept on this device; try again.");
    },
     
    [attemptId, router, storageKey],
  );

  const flush = useCallback(async () => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    if (inFlight.current || submittingRef.current) return;
    if (!navigator.onLine) return setStatus("offline");
    const batch = takeBatch();
    if (!batch.length) return;
    inFlight.current = true;
    setStatus("saving");
    const res = await saveDescriptivePaper({ attemptId, answers: batch }).catch(() => null);
    inFlight.current = false;
    if (res?.ok) {
      const local = readLocal(storageKey);
      for (const b of batch) if (local[b.questionId]?.text === b.text) delete local[b.questionId];
      writeLocal(storageKey, local);
      setStatus(dirty.current.size ? "saving" : "saved");
      if (dirty.current.size) void flush();
      return;
    }
    if (res && !res.ok && res.reason === "expired") return void submit("timeout");
    if (res && !res.ok && res.reason === "submitted") return router.replace(`/descriptive/results/${attemptId}`);
    giveBack(batch);
    if (res && !res.ok && res.reason === "auth") toast.error("Your session has expired. Sign in again; your answers are kept on this device.");
    setStatus(navigator.onLine ? "error" : "offline");
    saveTimer.current = setTimeout(() => void flush(), RETRY_MS);
     
  }, [attemptId, router, storageKey, submit]);

  /** For leaving the test: true once everything is on the server. */
  const saveAll = useCallback(async () => {
    // A save already on its way finishes first, then anything newer goes. Gives up after about ten seconds.
    for (let i = 0; i < 40 && inFlight.current; i++) await new Promise((r) => setTimeout(r, 250));
    await flush();
    return !inFlight.current && dirty.current.size === 0;
  }, [flush]);

  const onChange = (v: string) => {
    if (submittingRef.current) return;
    textsRef.current = { ...textsRef.current, [q.id]: v };
    setTexts(textsRef.current);
    dirty.current.add(q.id);
    const local = readLocal(storageKey);
    local[q.id] = { text: v, at: Date.now() };
    writeLocal(storageKey, local);
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => void flush(), SAVE_DEBOUNCE_MS);
  };

  // Text that never reached the server (offline, crash) is restored from this device.
  useEffect(() => {
    const local = readLocal(storageKey);
    let restored = 0;
    for (const [id, box] of Object.entries(local)) {
      if (!questions.some((x) => x.id === id)) continue;
      if (box.text !== (initial[id] ?? "")) {
        textsRef.current = { ...textsRef.current, [id]: box.text };
        dirty.current.add(id);
        restored++;
      }
    }
    if (restored) {
      setTexts(textsRef.current);
      toast.info("Restored answers saved on this device.");
      void flush();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Clock, time per question, warnings, auto-submit.
  useEffect(() => {
    const warned = new Set<number>();
    let lastTimeFlush = Date.now();
    const id = setInterval(() => {
      const t = Date.now() + skew;
      setNow(t);
      if (document.visibilityState === "visible" && !submittingRef.current) {
        const qid = currentId.current;
        seconds.current.set(qid, (seconds.current.get(qid) ?? 0) + 1);
        if (Date.now() - lastTimeFlush > 30_000) {
          lastTimeFlush = Date.now();
          void flush();
        }
      }
      const left = deadline - t;
      for (const mark of [AMBER_MS, RED_MS]) {
        if (left <= mark && left > mark - 3000 && !warned.has(mark)) {
          warned.add(mark);
          toast.warning(mark === RED_MS ? "2 minutes left" : "10 minutes left");
        }
      }
      if (left <= 0) void submit("timeout");
    }, 1000);
    return () => clearInterval(id);
  }, [deadline, skew, flush, submit]);

  useEffect(() => {
    const onOnline = () => void flush();
    const onOffline = () => setStatus("offline");
    const onHide = () => document.visibilityState === "hidden" && void flush();
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (dirty.current.size && !submittingRef.current) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("beforeunload", onBeforeUnload);
    };
  }, [flush]);

  const go = (i: number) => {
    void flush();
    setIndex(Math.min(Math.max(i, 0), questions.length - 1));
    setPaletteOpen(false);
    window.scrollTo({ top: 0 });
  };

  const wordsBy = useMemo(() => Object.fromEntries(questions.map((x) => [x.id, countWords(texts[x.id] ?? "")])), [questions, texts]);
  const written = questions.filter((x) => wordsBy[x.id] > 0).length;
  const red = remaining <= RED_MS;
  const amber = remaining <= AMBER_MS;
  const clock = formatClock(remaining);

  const palette = (
    <div>
      <ol className="grid grid-cols-1 gap-2">
        {questions.map((x, i) => {
          const w = wordsBy[x.id];
          const band = lengthBand(w, x.wordLimit);
          return (
            <li key={x.id}>
              <button
                type="button"
                onClick={() => go(i)}
                aria-current={i === index ? "true" : undefined}
                className={cn(
                  "flex w-full items-center gap-3 rounded-xl border p-3 text-left text-sm transition-colors",
                  i === index ? "border-foreground bg-muted" : "hover:bg-muted",
                )}
              >
                <span
                  className={cn(
                    "inline-flex size-8 shrink-0 items-center justify-center rounded-lg border font-semibold tabular-nums",
                    w > 0 ? "border-success bg-success text-primary-foreground" : "bg-card",
                  )}
                >
                  {x.no}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{x.typeTitle}</span>
                  <span
                    className={cn(
                      "block text-xs tabular-nums",
                      band === "far-over" ? "text-danger-soft-foreground" : "text-muted-foreground",
                    )}
                  >
                    {w > 0 ? `${w}${x.wordLimit ? ` / ${x.wordLimit}` : ""} words` : "Not started"} · {x.marks} marks
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      <p className="mt-3 text-sm text-muted-foreground">
        {written} of {questions.length} written
      </p>
    </div>
  );

  return (
    <div className="flex min-h-dvh flex-col bg-subtle">
      <header className="sticky top-0 z-30 border-b bg-background/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-2 px-3 sm:h-16 sm:gap-3 sm:px-6">
          <ExitTest href={exitHref} save={saveAll} timeLeft={clock} disabled={submitting} />
          <h1 className="min-w-0 flex-1 truncate text-sm font-medium sm:text-base">
            <span className="max-[24.99rem]:sr-only">{title}</span>
          </h1>
          <SaveStatus status={status} />
          <div
            role="timer"
            aria-live={red ? "assertive" : "off"}
            aria-label={`Time left ${clock}`}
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
          <Button variant="outline" size="icon-sm" className="lg:hidden" onClick={() => setPaletteOpen(true)} aria-label="Questions">
            <Grid3x3 />
          </Button>
          <Button size="sm" onClick={() => setConfirmOpen(true)} disabled={submitting}>
            Submit
          </Button>
        </div>
      </header>

      <div className="mx-auto grid w-full max-w-6xl flex-1 grid-cols-[minmax(0,1fr)] gap-6 px-3 py-4 sm:px-6 sm:py-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <main id="main" className="min-w-0 space-y-4">
          <div className="rounded-2xl border bg-card">
            <div className="flex items-center justify-between gap-3 border-b px-4 py-3 text-sm sm:px-6">
              <p className="font-medium">
                Question {q.no} <span className="text-muted-foreground">· {q.typeTitle}</span>
              </p>
              <p className="text-muted-foreground tabular-nums">
                {q.marks} marks{q.wordLimit ? ` · ${q.wordLimit} words` : ""}
              </p>
            </div>
            <div className="px-4 py-4 sm:px-6">
              <div className="text-[1.0625rem] leading-relaxed">{q.prompt}</div>
              {q.instructions && <div className="mt-3 text-sm text-muted-foreground">{q.instructions}</div>}
            </div>
            {q.passage && (
              <details open className="group border-t" key={`p-${q.id}`}>
                <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 font-medium sm:px-6 [&::-webkit-details-marker]:hidden">
                  Passage
                  <span className="text-sm font-normal text-muted-foreground group-open:hidden">Show</span>
                  <span className="hidden text-sm font-normal text-muted-foreground group-open:inline">Hide</span>
                </summary>
                <div className="max-h-[50vh] overflow-y-auto border-t px-4 py-4 leading-relaxed sm:px-6">{q.passage}</div>
              </details>
            )}
          </div>
          <AnswerBox
            key={q.id}
            value={texts[q.id] ?? ""}
            onChange={onChange}
            label={`Answer to question ${q.no}`}
            describedBy="paper-word-meter"
            disabled={submitting}
          />
          <WordMeter id="paper-word-meter" words={wordsBy[q.id]} limit={q.wordLimit} />
        </main>

        <aside className="hidden lg:block" aria-label="Questions">
          <div className="sticky top-24 rounded-2xl border bg-card p-4">
            <h2 className="mb-3 font-medium">Questions</h2>
            {palette}
          </div>
        </aside>
      </div>

      <div className="sticky bottom-0 z-20 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-3 py-3 sm:px-6">
          <Button variant="outline" onClick={() => go(index - 1)} disabled={index === 0}>
            <ArrowLeft /> <span className="max-sm:sr-only">Previous</span>
          </Button>
          <p className="text-sm text-muted-foreground tabular-nums">
            {index + 1} of {questions.length}
          </p>
          {index < questions.length - 1 ? (
            <Button onClick={() => go(index + 1)}>
              Next <ArrowRight />
            </Button>
          ) : (
            <Button onClick={() => setConfirmOpen(true)} disabled={submitting}>
              Finish
            </Button>
          )}
        </div>
      </div>

      <Dialog open={paletteOpen} onOpenChange={setPaletteOpen}>
        <SheetContent title="Questions">{palette}</SheetContent>
      </Dialog>

      <Dialog open={confirmOpen} onOpenChange={(o) => !submitting && setConfirmOpen(o)}>
        <DialogContent>
          <DialogTitle>Submit the paper?</DialogTitle>
          <DialogDescription>
            You have {clock} left. After submitting you&apos;ll see the model answers and can score each answer yourself.
          </DialogDescription>
          <dl className="grid grid-cols-2 gap-2 text-center">
            <div className="rounded-xl bg-success-soft p-3 text-success-soft-foreground">
              <dd className="text-2xl font-semibold tabular-nums">{written}</dd>
              <dt className="text-xs">Written</dt>
            </div>
            <div className="rounded-xl bg-muted p-3">
              <dd className="text-2xl font-semibold tabular-nums">{questions.length - written}</dd>
              <dt className="text-xs text-muted-foreground">Not started</dt>
            </div>
          </dl>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="outline" onClick={() => setConfirmOpen(false)} disabled={submitting}>
              Keep writing
            </Button>
            <Button onClick={() => void submit("manual")} disabled={submitting}>
              {submitting ? "Submitting…" : "Submit paper"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
