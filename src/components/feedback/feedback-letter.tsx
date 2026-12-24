"use client";

import { Heart, LoaderCircle, Send, Star } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { Stars } from "@/components/feedback/stars";
import { Logo } from "@/components/layout/logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { FeedbackKind } from "@/db/schema";
import { sendFeedback } from "@/lib/actions/feedback";
import { FEEDBACK_KIND_KEYS, FEEDBACK_KINDS, FEEDBACK_MAX_LENGTH, RATING_LABELS } from "@/lib/feedback";
import { cn } from "@/lib/utils";
import styles from "./letter.module.css";

/** Length of the envelope animation in letter.module.css. */
const FLIGHT_MS = 4000;

type Phase = "write" | "flying" | "thanks";

export function FeedbackLetter({ account }: { account: { name: string; email: string | null } | null }) {
  const id = useId();
  const [phase, setPhase] = useState<Phase>("write");
  const [kind, setKind] = useState<FeedbackKind>("suggestion");
  const [rating, setRating] = useState<number | null>(null);
  const [hovered, setHovered] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const [name, setName] = useState(account?.name ?? "");
  const [email, setEmail] = useState("");
  const [website, setWebsite] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const topRef = useRef<HTMLDivElement>(null);
  const thanksRef = useRef<HTMLHeadingElement>(null);

  // The page gets shorter when the form leaves: bring the envelope into view before its first frame.
  useLayoutEffect(() => {
    if (phase !== "write") topRef.current?.scrollIntoView({ block: "start", behavior: "instant" });
  }, [phase]);

  useEffect(() => {
    if (phase !== "flying") return;
    const t = setTimeout(() => setPhase("thanks"), FLIGHT_MS);
    return () => clearTimeout(t);
  }, [phase]);

  useEffect(() => {
    if (phase === "thanks") thanksRef.current?.focus({ preventScroll: true });
  }, [phase]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const res = await sendFeedback({ kind, rating, message, name, email, website });
      // The letter only leaves once it is safely stored; otherwise it stays here to try again.
      if (!res.ok) setError(res.message);
      else setPhase(window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "thanks" : "flying");
    } catch {
      setError("Couldn't send your letter. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  function writeAnother() {
    setMessage("");
    setRating(null);
    setPhase("write");
  }

  const replyTo = account?.email ?? email.trim();
  const shown = hovered ?? rating;

  return (
    <div ref={topRef} className="scroll-mt-24">
      <p role="status" className="sr-only">
        {phase === "flying" ? "Sending your letter" : ""}
      </p>

      {phase === "write" && (
        <form onSubmit={send} className="rounded-2xl border bg-card p-5 shadow-sm sm:p-8">
          <fieldset>
            <legend className="text-sm font-medium">What is your letter about?</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {FEEDBACK_KIND_KEYS.map((k) => (
                <label
                  key={k}
                  className={cn(
                    "flex h-10 cursor-pointer items-center rounded-full border px-4 text-sm font-medium transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring",
                    kind === k ? "border-foreground bg-foreground text-background" : "hover:bg-muted",
                  )}
                >
                  <input type="radio" name={`${id}-kind`} checked={kind === k} onChange={() => setKind(k)} className="sr-only" />
                  {FEEDBACK_KINDS[k].label}
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset className="mt-6">
            <legend className="text-sm font-medium">
              How is StudyPods so far? <span className="font-normal text-muted-foreground">(optional)</span>
            </legend>
            <div className="mt-1 flex flex-wrap items-center gap-x-3">
              <div className="-ml-1.5 flex" onMouseLeave={() => setHovered(null)}>
                {RATING_LABELS.map((label, i) => {
                  const n = i + 1;
                  return (
                    <label
                      key={n}
                      onMouseEnter={() => setHovered(n)}
                      className="relative grid size-11 cursor-pointer place-items-center rounded-lg transition-transform hover:scale-110 has-focus-visible:outline-2 has-focus-visible:outline-ring"
                    >
                      <input
                        type="radio"
                        name={`${id}-rating`}
                        aria-label={`${n} ${n === 1 ? "star" : "stars"}: ${label}`}
                        checked={rating === n}
                        onChange={() => setRating(n)}
                        className="sr-only"
                      />
                      <Star
                        className={cn("size-8 transition-colors", shown && n <= shown ? "fill-review text-review" : "text-input")}
                        strokeWidth={1.5}
                        aria-hidden="true"
                      />
                    </label>
                  );
                })}
              </div>
              <span className="text-sm text-muted-foreground" aria-hidden="true">
                {shown ? RATING_LABELS[shown - 1] : ""}
              </span>
            </div>
          </fieldset>

          <div className="mt-6 border-t pt-6">
            <label htmlFor={`${id}-message`} className="font-display text-xl font-semibold tracking-tight">
              Dear StudyPods,
            </label>
            {/* Ruled paper: the lines scroll with the text and match its 2.25rem line height. */}
            <textarea
              id={`${id}-message`}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              maxLength={FEEDBACK_MAX_LENGTH}
              rows={5}
              placeholder={FEEDBACK_KINDS[kind].prompt}
              className="mt-2 block w-full resize-y rounded-md bg-[repeating-linear-gradient(to_bottom,transparent_0,transparent_calc(2.25rem-1px),var(--border)_calc(2.25rem-1px),var(--border)_2.25rem)] bg-local px-1 text-base leading-9 placeholder:text-muted-foreground"
            />
            <div className="mt-5 flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <label htmlFor={`${id}-name`} className="flex items-center gap-1.5 font-display text-lg font-semibold">
                With love <Heart className="size-4 fill-danger text-danger" aria-hidden="true" />
                <span className="sr-only">, your name (optional)</span>
              </label>
              <input
                id={`${id}-name`}
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={80}
                autoComplete="name"
                placeholder="Your name, if you like"
                className="h-11 min-w-0 flex-1 basis-48 border-b border-input bg-transparent px-1 text-base placeholder:text-muted-foreground focus-visible:border-ring"
              />
            </div>
          </div>

          {account ? (
            <p className="mt-5 text-sm text-muted-foreground">
              You&apos;re signed in{account.email ? ` as ${account.email}` : ""}, so we can see who sent this and write back.
            </p>
          ) : (
            <div className="mt-5">
              <label htmlFor={`${id}-email`} className="text-sm font-medium">
                Email <span className="font-normal text-muted-foreground">(optional, only if you&apos;d like a reply)</span>
              </label>
              <Input
                id={`${id}-email`}
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                maxLength={200}
                autoComplete="email"
                className="mt-1.5"
              />
            </div>
          )}

          <div className="hidden" aria-hidden="true">
            <label>
              Leave this empty
              <input tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
            </label>
          </div>

          {error && (
            <p role="alert" className="mt-5 rounded-lg bg-danger-soft p-3 text-sm text-danger-soft-foreground">
              {error}
            </p>
          )}
          <Button type="submit" size="lg" disabled={busy} className="mt-6 w-full sm:w-auto">
            {busy ? <LoaderCircle className="animate-spin" /> : <Send />} {busy ? "Sending…" : "Send letter"}
          </Button>
        </form>
      )}

      {phase === "flying" && (
        <div className={styles.stage} aria-hidden="true" data-testid="envelope">
          <svg className={styles.trail} viewBox="0 0 384 320" fill="none">
            <path d="M0 300 C 90 330, 130 190, 200 180 S 330 90, 380 10" stroke="currentColor" strokeWidth="2.5" strokeDasharray="2 10" strokeLinecap="round" />
          </svg>
          <div className={styles.envelope}>
            <div className={styles.back} />
            <div className={styles.flap}>
              <svg viewBox="0 0 288 132" preserveAspectRatio="none">
                <path d="M12 0 H276 Q288 0 288 12 V18 L154 123 Q144 131 134 123 L0 18 V12 Q0 0 12 0 Z" fill="var(--env-flap)" />
              </svg>
            </div>
            <div className={styles.letter}>
              <div className="flex h-full flex-col overflow-hidden rounded-lg border bg-card p-4 text-sm shadow-md">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display font-semibold">Dear StudyPods,</span>
                  {rating && <Stars rating={rating} className="[&_svg]:size-3" />}
                </div>
                <p className="mt-1.5 line-clamp-4 flex-1 break-words text-muted-foreground">{message}</p>
                <p className="mt-1.5 truncate font-display font-semibold">With love{name.trim() && `, ${name.trim()}`}</p>
              </div>
            </div>
            <div className={styles.pocket}>
              <svg viewBox="0 0 288 192" preserveAspectRatio="none">
                <path d="M0 8 L134 108 Q144 115 154 108 L288 8 V180 Q288 192 276 192 H12 Q0 192 0 180 Z" fill="var(--env-pocket)" />
                <path d="M4 188 L112 92 M284 188 L176 92" stroke="var(--env-inside)" strokeOpacity="0.45" strokeWidth="1.5" />
              </svg>
            </div>
            <div className={styles.seal}>
              <span className="grid size-12 place-items-center rounded-full bg-danger shadow-md">
                <Heart className="size-6 fill-white text-white" />
              </span>
            </div>
          </div>
        </div>
      )}

      {phase === "thanks" && (
        // The same deep green in light and dark mode: white text sits on the dark side, the light stays top right.
        <div className="relative isolate flex min-h-[30rem] flex-col overflow-hidden rounded-3xl bg-[#04433c] p-6 text-white sm:p-9">
          <div className={styles.glass} aria-hidden="true">
            <div className={styles.glow} />
            <div className={styles.ribs} />
            <div className={styles.grain} />
          </div>
          <div className="flex items-start justify-between" aria-hidden="true">
            <Logo className="[&>span]:text-[#a6f76f]" />
            <Heart className={cn(styles.heart, "size-9 fill-[#04433c] text-[#04433c]")} />
          </div>
          <div className={cn(styles.thanks, "mt-auto pt-40")}>
            <h2
              ref={thanksRef}
              tabIndex={-1}
              className={cn(
                "max-w-full leading-[1.02] font-semibold tracking-[-0.04em] break-words outline-none",
                name.trim().length > 12 ? "text-4xl sm:text-5xl" : "text-5xl sm:text-6xl",
              )}
            >
              Thank you{name.trim() && `, ${name.trim()}`}!
            </h2>
            <p className="mt-4 max-w-sm break-words text-white/90">
              Your letter has reached us, and we read every one.
              {kind === "help" && replyTo && ` We'll reply to ${replyTo}.`}
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Button asChild className="bg-[#a6f76f] text-[#04332e] hover:bg-[#bdfb92] focus-visible:outline-white">
                <Link href="/">Back to studying</Link>
              </Button>
              <Button
                variant="outline"
                onClick={writeAnother}
                className="border-white/40 bg-[#04332e]/60 text-white hover:bg-[#04332e] focus-visible:outline-white"
              >
                Write another
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
