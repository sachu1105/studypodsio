"use client";

import { AlertTriangle, Eye, EyeOff } from "lucide-react";
import Link from "next/link";
import { createContext, useContext, useEffect, useState } from "react";
import { InlineMd } from "@/components/content/inline-md";
import { OptionButton } from "@/components/practice/option-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { questionAnchor } from "@/lib/pyq-href";
import { cn } from "@/lib/utils";

type Letter = "a" | "b" | "c" | "d";

/** Short enough for two options side by side on a phone, with no word that would stick out. */
const isShort = (option: string) => option.length <= 13 && option.split(/\s+/).every((word) => word.length <= 9);
type RevealAll = { all: boolean; version: number; set: (v: boolean) => void };
const Ctx = createContext<RevealAll>({ all: false, version: 0, set: () => {} });

export function RevealAllProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState({ all: false, version: 0 });
  return (
    <Ctx.Provider value={{ ...state, set: (all) => setState((s) => ({ all, version: s.version + 1 })) }}>{children}</Ctx.Provider>
  );
}

export function RevealAllButton({ label = "answers" }: { label?: string }) {
  const { all, set } = useContext(Ctx);
  return (
    <Button type="button" variant={all ? "soft" : "outline"} size="sm" aria-label={`${all ? "Hide" : "Show"} all ${label}`} onClick={() => set(!all)}>
      {all ? <EyeOff /> : <Eye />}
      <span className="max-sm:hidden">{`${all ? "Hide" : "Show"} all ${label}`}</span>
      <span className="sm:hidden">{all ? "Hide" : "Answers"}</span>
    </Button>
  );
}

/** Follows "Show all", but each item can also be toggled on its own. */
export function useReveal() {
  const { all, version } = useContext(Ctx);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (version > 0) setShown(all);
  }, [all, version]);
  return [shown, setShown] as const;
}

export function PyqQuestionCard({
  no,
  text,
  options,
  topic,
  outdatedYear,
  answer,
  explanation,
}: {
  no: number;
  text: string;
  options: [string, string, string, string];
  topic: { title: string; href: string | null };
  /** Set when this is an old current-affairs question. */
  outdatedYear: number | null;
  /** Null when the visitor may not see answers. */
  answer: Letter | null;
  explanation: React.ReactNode;
}) {
  const [shown, setShown] = useReveal();
  const [picked, setPicked] = useState<Letter | null>(null);
  const reveal = shown && answer !== null;
  const check = (l: Letter) => {
    setPicked(l);
    setShown(true);
  };
  const toggle = () => {
    setPicked(null);
    setShown(!shown);
  };
  const stateOf = (l: Letter) => (!reveal ? "idle" : l === answer ? "correct" : l === picked ? "wrong" : "dimmed");
  return (
    <li id={questionAnchor(no)} className="scroll-mt-14 rounded-2xl border bg-card p-4 sm:p-5" aria-labelledby={`pq-${no}`}>
      <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
        <span className="font-semibold text-foreground tabular-nums">Q{no}</span>
        {topic.href ? (
          <Link href={topic.href} className="hover:text-primary hover:underline">
            {topic.title}
          </Link>
        ) : (
          <span>{topic.title}</span>
        )}
        {outdatedYear && (
          <Badge variant="warning">
            <AlertTriangle /> May be outdated
          </Badge>
        )}
      </div>
      {outdatedYear && (
        <p className="mt-2 rounded-lg bg-warning-soft px-3 py-2 text-sm text-warning-soft-foreground">
          Current affairs from {outdatedYear}: the answer may have changed.
        </p>
      )}
      <p id={`pq-${no}`} className="mt-2 leading-relaxed font-medium">
        <InlineMd text={text} />
      </p>
      <div className={cn("mt-3 grid grid-cols-[minmax(0,1fr)] gap-2 md:grid-cols-2", options.every(isShort) && "min-[375px]:grid-cols-2")}>
        {options.map((o, i) => {
          const l = "abcd"[i] as Letter;
          return <OptionButton key={l} letter={l} text={o} state={stateOf(l)} disabled={answer === null || reveal} onClick={() => check(l)} />;
        })}
      </div>
      {answer !== null && (
        <div className="mt-3">
          <Button type="button" size="sm" variant="ghost" aria-expanded={shown} onClick={toggle}>
            {shown ? <EyeOff /> : <Eye />} {shown ? "Hide answer" : "Show answer"}
          </Button>
          {reveal && (
            <div className="mt-2 rounded-lg bg-muted p-3 text-sm">
              <p className="font-medium" role={picked ? "status" : undefined}>
                {picked === answer ? "Correct! " : picked ? "Not quite. " : ""}Answer: <span className="uppercase">{answer}</span>
              </p>
              {explanation && <div className="mt-1 text-muted-foreground">{explanation}</div>}
            </div>
          )}
        </div>
      )}
    </li>
  );
}

export function ModelAnswerReveal({ children }: { children: React.ReactNode }) {
  const [shown, setShown] = useReveal();
  return (
    <div className="mt-3">
      <Button type="button" size="sm" variant="ghost" aria-expanded={shown} onClick={() => setShown(!shown)}>
        {shown ? <EyeOff /> : <Eye />} {shown ? "Hide model answer" : "Show model answer"}
      </Button>
      {shown && <div className="mt-2 rounded-lg bg-muted p-3 sm:p-4">{children}</div>}
    </div>
  );
}
