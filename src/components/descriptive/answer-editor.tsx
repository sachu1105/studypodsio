"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Check, CloudOff, LoaderCircle, Send, Timer, TimerOff, WifiOff } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { saveDescriptiveDraft, submitDescriptiveAnswer } from "@/lib/actions/descriptive";
import { cn, countWords } from "@/lib/utils";
import { AnswerBox, formatClock, lengthBand, localDraft, WordMeter } from "./writing";

type Status = "idle" | "saving" | "saved" | "offline" | "error";

const SAVE_DEBOUNCE_MS = 1500;
const RETRY_MS = 10_000;
const AMBER_MS = 5 * 60_000;
const RED_MS = 60_000;

export function SaveStatus({ status, className }: { status: Status; className?: string }) {
  const label =
    status === "saving"
      ? "Saving…"
      : status === "saved"
        ? "Saved"
        : status === "offline"
          ? "Offline, kept on this device"
          : status === "error"
            ? "Not saved, retrying"
            : "";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 text-xs",
        status === "error" || status === "offline" ? "text-warning-soft-foreground" : "text-muted-foreground",
        className,
      )}
      aria-live="polite"
      data-testid="save-status"
      data-status={status}
    >
      {status === "saving" && <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />}
      {status === "saved" && <Check className="size-4" aria-hidden="true" />}
      {status === "offline" && <WifiOff className="size-4" aria-hidden="true" />}
      {status === "error" && <CloudOff className="size-4" aria-hidden="true" />}
      <span className="sr-only sm:not-sr-only">{label}</span>
    </span>
  );
}

export type EditorQuestion = {
  id: string;
  marks: number;
  wordLimit: number | null;
  suggestedMinutes: number | null;
  typeTitle: string;
};

export function AnswerEditor({
  question,
  prompt,
  passage,
  instructions,
  draft,
  backHref,
  footer,
}: {
  question: EditorQuestion;
  prompt: React.ReactNode;
  passage: React.ReactNode | null;
  instructions: React.ReactNode | null;
  draft: { text: string; updatedAt: string } | null;
  backHref: string;
  footer?: React.ReactNode;
}) {
  const router = useRouter();
  const storageKey = `studypods.desc.draft.${question.id}`;
  const timerKey = `studypods.desc.timer.${question.id}`;

  const [text, setText] = useState(draft?.text ?? "");
  const [status, setStatus] = useState<Status>(draft ? "saved" : "idle");
  const [restored, setRestored] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [timerEnd, setTimerEnd] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());

  const textRef = useRef(text);
  const dirty = useRef(false);
  const seconds = useRef(0);
  const inFlight = useRef(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const words = useMemo(() => countWords(text), [text]);

  const save = useCallback(async () => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    if (inFlight.current || !dirty.current) return;
    if (typeof navigator !== "undefined" && !navigator.onLine) return setStatus("offline");
    inFlight.current = true;
    const sent = textRef.current;
    const secs = Math.min(3600, Math.round(seconds.current));
    seconds.current -= secs;
    dirty.current = false;
    setStatus("saving");
    const res = await saveDescriptiveDraft({ questionId: question.id, text: sent, seconds: secs }).catch(() => null);
    inFlight.current = false;
    if (res?.ok) {
      if (textRef.current === sent) localDraft.clear(storageKey);
      setStatus(dirty.current ? "saving" : "saved");
      if (dirty.current) void save();
      return;
    }
    dirty.current = true;
    seconds.current += secs;
    if (res && !res.ok && res.reason === "auth") {
      setStatus("error");
      toast.error("Your session has expired. Sign in again; your answer is kept on this device.");
      return;
    }
    if (res && !res.ok && res.reason === "invalid") {
      setStatus("error");
      toast.error(res.error ?? "Couldn't save this answer.");
      return;
    }
    setStatus(navigator.onLine ? "error" : "offline");
    saveTimer.current = setTimeout(() => void save(), RETRY_MS);
  }, [question.id, storageKey]);

  const onChange = (v: string) => {
    textRef.current = v;
    setText(v);
    dirty.current = true;
    localDraft.write(storageKey, v);
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => void save(), SAVE_DEBOUNCE_MS);
  };

  // Restore newer text from this device (written offline, or lost before it reached the server).
  useEffect(() => {
    const local = localDraft.read(storageKey);
    const serverAt = draft ? Date.parse(draft.updatedAt) : 0;
    if (local && local.text !== (draft?.text ?? "") && local.at > serverAt && local.text.trim()) {
      textRef.current = local.text;
      setText(local.text);
      setRestored(true);
      dirty.current = true;
      void save();
    }
    const t = Number(localStorage.getItem(timerKey));
    if (t > Date.now()) setTimerEnd(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Clock + time spent (counted while the page is visible).
  useEffect(() => {
    const id = setInterval(() => {
      setNow(Date.now());
      if (document.visibilityState === "visible") seconds.current += 1;
    }, 1000);
    return () => clearInterval(id);
  }, []);

  // Save when the network returns or the tab is hidden; warn before leaving with unsaved text.
  useEffect(() => {
    const onOnline = () => void save();
    const onOffline = () => setStatus("offline");
    const onHide = () => {
      if (document.visibilityState === "hidden") {
        if (seconds.current >= 5) dirty.current = true;
        void save();
      }
    };
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (dirty.current && !submitting) {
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
  }, [save, submitting]);

  // Ctrl/Cmd+S saves now.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        dirty.current = true;
        void save();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [save]);

  const timerMinutes = question.suggestedMinutes ?? 15;
  const left = timerEnd ? timerEnd - now : null;
  const timeUp = left !== null && left <= 0;
  const warnedUp = useRef(false);
  useEffect(() => {
    if (timeUp && !warnedUp.current) {
      warnedUp.current = true;
      toast.info("Time's up. Finish your sentence and submit when ready.");
    }
  }, [timeUp]);

  function toggleTimer() {
    if (timerEnd) {
      setTimerEnd(null);
      localStorage.removeItem(timerKey);
    } else {
      const end = Date.now() + timerMinutes * 60_000;
      warnedUp.current = false;
      setTimerEnd(end);
      localStorage.setItem(timerKey, String(end));
    }
  }

  async function submit() {
    setSubmitting(true);
    if (saveTimer.current) clearTimeout(saveTimer.current);
    const secs = Math.min(3600, Math.round(seconds.current));
    const res = await submitDescriptiveAnswer({ questionId: question.id, text: textRef.current, seconds: secs }).catch(() => null);
    if (res?.ok) {
      dirty.current = false;
      localDraft.clear(storageKey);
      localStorage.removeItem(timerKey);
      router.push(`/descriptive/answers/${res.answerId}`);
      return;
    }
    setSubmitting(false);
    toast.error(res?.error ?? "Couldn't reach the server. Your answer is kept on this device; try again.");
  }

  const band = lengthBand(words, question.wordLimit);
  const meterId = "word-meter";

  return (
    <div className="flex min-h-dvh flex-col bg-subtle">
      <header className="sticky top-0 z-30 border-b bg-background/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-2 px-3 sm:h-16 sm:gap-3 sm:px-6">
          <Button asChild variant="ghost" size="icon-sm">
            <Link href={backHref} aria-label="Back">
              <ArrowLeft />
            </Link>
          </Button>
          <h1 className="min-w-0 flex-1 truncate text-sm font-medium sm:text-base">
            {question.typeTitle} <span className="text-muted-foreground">· {question.marks} marks</span>
          </h1>
          <SaveStatus status={status} />
          <button
            type="button"
            onClick={toggleTimer}
            aria-pressed={timerEnd !== null}
            aria-label={timerEnd ? `Timer: ${formatClock(left ?? 0)} left. Stop timer` : `Start a ${timerMinutes}-minute timer`}
            className={cn(
              "inline-flex h-9 min-w-[5.5rem] items-center justify-center gap-1.5 rounded-lg border px-2.5 font-mono text-sm font-semibold tabular-nums transition-colors",
              left === null
                ? "bg-card font-sans font-medium hover:bg-muted"
                : left <= RED_MS
                  ? "border-danger bg-danger-soft text-danger-soft-foreground"
                  : left <= AMBER_MS
                    ? "border-warning-soft-foreground/40 bg-warning-soft text-warning-soft-foreground"
                    : "bg-card",
            )}
          >
            {timerEnd ? <TimerOff className="size-4" aria-hidden="true" /> : <Timer className="size-4" aria-hidden="true" />}
            {timerEnd ? formatClock(left ?? 0) : `${timerMinutes} min`}
          </button>
        </div>
      </header>

      <div
        className={cn(
          "mx-auto grid w-full flex-1 gap-5 px-3 py-4 sm:px-6 sm:py-6",
          passage ? "max-w-6xl lg:grid-cols-2" : "max-w-3xl",
        )}
      >
        <section aria-label="Question" className="min-w-0 space-y-4">
          <div className="rounded-2xl border bg-card p-4 sm:p-6">
            <div className="text-[1.0625rem] leading-relaxed">{prompt}</div>
            {instructions && <div className="mt-3 text-sm text-muted-foreground">{instructions}</div>}
            <p className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
              {question.wordLimit && <span>About {question.wordLimit} words</span>}
              <span>{question.marks} marks</span>
              {question.suggestedMinutes && <span>{question.suggestedMinutes} min suggested</span>}
            </p>
          </div>
          {passage && (
            <details open className="group rounded-2xl border bg-card lg:sticky lg:top-20">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 font-medium sm:px-6 [&::-webkit-details-marker]:hidden">
                Passage
                <span className="text-sm font-normal text-muted-foreground group-open:hidden">Show</span>
                <span className="hidden text-sm font-normal text-muted-foreground group-open:inline">Hide</span>
              </summary>
              <div className="max-h-[60vh] overflow-y-auto border-t px-4 py-4 leading-relaxed sm:px-6 lg:max-h-[calc(100dvh-12rem)]">
                {passage}
              </div>
            </details>
          )}
        </section>

        <section aria-label="Your answer" className="min-w-0">
          {restored && (
            <p className="mb-3 rounded-xl bg-primary-soft p-3 text-sm text-primary-soft-foreground" role="status">
              Restored text you wrote on this device that hadn&apos;t reached the server yet.
            </p>
          )}
          <AnswerBox value={text} onChange={onChange} label="Your answer" describedBy={meterId} disabled={submitting} />
          {footer && <div className="mt-8">{footer}</div>}
        </section>
      </div>

      <div className="sticky bottom-0 z-20 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
        <div
          className={cn(
            "mx-auto flex items-center gap-4 px-3 py-3 sm:px-6",
            passage ? "max-w-6xl" : "max-w-3xl",
          )}
        >
          <WordMeter id={meterId} words={words} limit={question.wordLimit} className="min-w-0 flex-1" />
          <Button onClick={() => setConfirmOpen(true)} disabled={submitting || words === 0}>
            <Send /> Submit
          </Button>
        </div>
      </div>

      <Dialog open={confirmOpen} onOpenChange={(o) => !submitting && setConfirmOpen(o)}>
        <DialogContent>
          <DialogTitle>Submit your answer?</DialogTitle>
          <DialogDescription>
            You&apos;ll see the model answer next to yours and score yourself against the marking points. You can&apos;t
            edit this answer after submitting, but you can write the question again.
          </DialogDescription>
          <p className="rounded-xl bg-muted p-3 text-sm">
            {words} word{words === 1 ? "" : "s"}
            {question.wordLimit ? ` of about ${question.wordLimit}` : ""}
            {band === "short" && ". It's on the short side."}
            {band === "far-over" && ". It's well over the limit."}
          </p>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="outline" onClick={() => setConfirmOpen(false)} disabled={submitting}>
              Keep writing
            </Button>
            <Button onClick={() => void submit()} disabled={submitting}>
              {submitting ? "Submitting…" : "Submit answer"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
