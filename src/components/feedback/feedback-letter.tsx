"use client";

import { Heart, LoaderCircle, Send, Star } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { EnvelopeFlight, WaxSeal } from "@/components/feedback/envelope";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { FeedbackKind } from "@/db/schema";
import { sendFeedback } from "@/lib/actions/feedback";
import { FEEDBACK_KIND_KEYS, FEEDBACK_KINDS, FEEDBACK_MAX_LENGTH, RATING_LABELS } from "@/lib/feedback";
import { cn } from "@/lib/utils";
import styles from "./letter.module.css";

/** Length of the envelope animation in letter.module.css. */
const FLIGHT_MS = 7700;

type Phase = "write" | "flying" | "thanks";

export function FeedbackLetter({
  account,
  initialRating = null,
}: {
  account: { name: string; email: string | null } | null;
  /** From the rating card: 4–5 stars open as "Just love", 1–3 as "A suggestion" (what would make it better). */
  initialRating?: number | null;
}) {
  const id = useId();
  const [phase, setPhase] = useState<Phase>("write");
  const [kind, setKind] = useState<FeedbackKind>(initialRating && initialRating >= 4 ? "love" : "suggestion");
  const [rating, setRating] = useState<number | null>(initialRating);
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
        <EnvelopeFlight message={message.trim()} name={name.trim()} rating={rating} />
      )}

      {phase === "thanks" && (
        <div className={cn(styles.thanks, "flex min-h-[24rem] flex-col items-center justify-center rounded-2xl border bg-card px-6 py-12 text-center")}>
          <WaxSeal className="size-16" />
          <h2 ref={thanksRef} tabIndex={-1} className="mt-5 max-w-full text-2xl font-medium tracking-tight break-words outline-none sm:text-3xl">
            Thank you{name.trim() && `, ${name.trim()}`}!
          </h2>
          <p className="mt-2 max-w-md break-words text-muted-foreground">
            Your letter has reached us, and we read every one.
            {kind === "help" && replyTo && ` We'll reply to ${replyTo}.`}
          </p>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Button asChild>
              <Link href="/">Back to studying</Link>
            </Button>
            <Button variant="outline" onClick={writeAnother}>
              Write another
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
