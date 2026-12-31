"use client";

import { AlertTriangle, CheckCircle2, ListChecks, LoaderCircle, Trash2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useState } from "react";
import { toast } from "sonner";
import { textareaClass } from "@/components/admin/form";
import { LAST_TOPIC_KEY, TopicCombobox, type TopicChoice } from "@/components/admin/topic-combobox";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { commitJsonImport, validateJsonImport } from "@/lib/actions/admin/import";
import { matchTopic, parsePastedQuestions, type ParsedQuestion } from "@/lib/import/paste-parse";
import { cn } from "@/lib/utils";

type Choice = TopicChoice & { examSlug: string };
type Card = ParsedQuestion & {
  uid: number;
  /** Chosen topic; "" = use the default topic. */
  topicId: string;
  /** Problems the server found on the last check. */
  serverErrors: string[];
  note?: string;
};

const EXAMPLE = `Q1. Choose the synonym of "Abundant".
A) Scarce
B) Plentiful
C) Rare
D) Little
Ans: B
Exp: Abundant means existing in large quantities.
Topic: Synonyms & Antonyms

Q2. Who founded the SNDP Yogam?
A) Chattampi Swamikal
B) Ayyankali
C) Sree Narayana Guru
D) Vakkom Moulavi
Ans: C`;

let uidSeq = 0;

function cardProblems(c: Card, topic: Choice | undefined): string[] {
  const out: string[] = [];
  if (!c.question.trim()) out.push("No question text");
  const missing = c.options.map((o, i) => (o.trim() ? null : "ABCD"[i])).filter(Boolean);
  if (missing.length) out.push(`Missing option ${missing.join(", ")}`);
  else if (new Set(c.options.map((o) => o.trim().toLowerCase())).size < 4) out.push("Two options are identical");
  if (!c.answer) out.push("Choose the correct answer");
  if (!topic) out.push(c.topic && !c.topicId ? `Topic “${c.topic}” not found: pick one` : "Choose a topic");
  return out;
}

export function PasteImporter({ topics }: { topics: Choice[] }) {
  const [text, setText] = useState("");
  const [cards, setCards] = useState<Card[] | null>(null);
  const [defaultTopic, setDefaultTopic] = useState("");
  const [opts, setOpts] = useState({ verify: true, publish: true, skipDuplicates: true, important: false });
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ imported: number; skipped: string[] } | null>(null);
  const textId = useId();

  useEffect(() => {
    const last = localStorage.getItem(LAST_TOPIC_KEY);
    if (last && topics.some((t) => t.id === last)) setDefaultTopic(last);
  }, [topics]);

  const byId = new Map(topics.map((t) => [t.id, t]));
  const topicFor = (c: Card) => byId.get(c.topicId || (c.topic ? "" : defaultTopic));

  function parse() {
    const parsed = parsePastedQuestions(text);
    if (!parsed.length) return void toast.error("No questions found. Check the format below.");
    setCards(
      parsed.map((p) => ({
        ...p,
        uid: ++uidSeq,
        topicId: p.topic ? (matchTopic(p.topic, topics)?.id ?? "") : "",
        serverErrors: [],
      })),
    );
    setDone(null);
  }

  const update = (uid: number, patch: Partial<Card>) =>
    setCards((cs) => cs?.map((c) => (c.uid === uid ? { ...c, ...patch, serverErrors: [], note: undefined } : c)) ?? null);

  const problems = new Map((cards ?? []).map((c) => [c.uid, cardProblems(c, topicFor(c))]));
  const bad = (cards ?? []).filter((c) => problems.get(c.uid)!.length || c.serverErrors.length).length;

  async function importAll() {
    if (!cards?.length) return;
    const chosen = cards.map((c) => topicFor(c)!);
    const exams = new Set(chosen.map((t) => t.examSlug));
    if (exams.size > 1) return void toast.error("These questions are for more than one exam. Import them separately.");
    const payload = {
      exam: chosen[0].examSlug,
      questions: cards.map((c, i) => ({
        subject: chosen[i].subjectSlug,
        topic: chosen[i].slug,
        question: c.question.trim(),
        options: c.options.map((o) => o.trim()),
        answer: c.answer.toUpperCase(),
        explanation: c.explanation.trim(),
        important: opts.important,
        source: "manual",
      })),
    };
    const input = {
      type: "questions" as const,
      text: JSON.stringify(payload),
      options: { createMissingTopics: false, verify: opts.verify, publish: opts.publish, skipDuplicates: opts.skipDuplicates },
    };
    setBusy(true);
    try {
      const check = await validateJsonImport(input);
      if (check.errors.length) {
        const byIndex = new Map<number, string[]>();
        const general: string[] = [];
        for (const e of check.errors) {
          const m = /^\/questions\/(\d+)/.exec(e.path);
          if (m) byIndex.set(Number(m[1]), [...(byIndex.get(Number(m[1])) ?? []), e.message.replace(/^questions\[\d+\]\.?/, "")]);
          else general.push(e.message);
        }
        setCards((cs) => cs?.map((c, i) => ({ ...c, serverErrors: byIndex.get(i) ?? [] })) ?? null);
        toast.error(general[0] ?? "Some questions need fixing. Nothing was saved.");
        return;
      }
      const res = await commitJsonImport(input);
      if (!res.committed) return void toast.error(res.errors[0]?.message ?? "The import failed. Nothing was saved.");
      const skipped = res.rows.filter((r) => r.status === "duplicate").map((r) => r.label);
      const imported = res.counts.new;
      localStorage.setItem(LAST_TOPIC_KEY, chosen.at(-1)!.id);
      setDone({ imported, skipped });
      setCards(null);
      setText("");
      toast.success(`Imported ${imported} question${imported === 1 ? "" : "s"}.`);
    } catch {
      toast.error("The import failed. Nothing was saved.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      {done && (
        <div role="status" className="rounded-xl border bg-card p-4">
          <p className="flex items-center gap-2 font-medium text-success">
            <CheckCircle2 className="size-5" aria-hidden="true" /> Imported {done.imported} question{done.imported === 1 ? "" : "s"}
          </p>
          {done.skipped.length > 0 && (
            <div className="mt-2 text-sm text-muted-foreground">
              Skipped {done.skipped.length} already in the question bank:
              <ul className="mt-1 list-disc pl-5">
                {done.skipped.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ul>
            </div>
          )}
          <Link href="/admin/questions" className="mt-2 inline-block text-sm font-medium text-primary hover:underline">
            See them in Questions
          </Link>
        </div>
      )}

      <section className="rounded-xl border bg-card p-4 sm:p-5">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_18rem]">
          <div>
            <Label htmlFor={textId}>Questions</Label>
            <textarea
              id={textId}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                  e.preventDefault();
                  parse();
                }
              }}
              rows={14}
              placeholder={EXAMPLE}
              className={cn(textareaClass, "mt-1.5 font-mono text-sm leading-5")}
            />
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Button type="button" onClick={parse} disabled={!text.trim()}>
                <ListChecks /> Parse questions
              </Button>
              <Button type="button" variant="ghost" onClick={() => setText(EXAMPLE)}>
                Load example
              </Button>
              <span className="text-sm text-muted-foreground">Ctrl+Enter to parse</span>
            </div>
          </div>
          <div className="space-y-4 text-sm">
            <div className="rounded-lg bg-muted p-3">
              <p className="font-medium">Format</p>
              <ul className="mt-1 space-y-1 text-muted-foreground">
                <li><code>Q1.</code> starts a question (or leave a blank line between questions)</li>
                <li><code>A)</code> to <code>D)</code> options; <code>A.</code> and <code>(a)</code> work too</li>
                <li><code>Ans: B</code> the correct option</li>
                <li><code>Exp:</code> explanation (optional, can span lines)</li>
                <li><code>Topic:</code> topic name (optional; otherwise the default below)</li>
              </ul>
            </div>
            <div>
              <Label htmlFor="default-topic">Default topic</Label>
              <TopicCombobox
                id="default-topic"
                className="mt-1.5"
                topics={topics}
                value={defaultTopic || null}
                onChange={(t) => {
                  setDefaultTopic(t.id);
                  localStorage.setItem(LAST_TOPIC_KEY, t.id);
                }}
              />
              <p className="mt-1 text-muted-foreground">For questions without a Topic: line.</p>
            </div>
          </div>
        </div>
      </section>

      {cards && (
        <section aria-labelledby="parsed" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="parsed" className="text-lg font-medium">
              {cards.length} question{cards.length === 1 ? "" : "s"} found
            </h2>
            {bad > 0 ? (
              <Badge variant="danger">{bad} need fixing</Badge>
            ) : (
              <Badge variant="success">All look good</Badge>
            )}
          </div>
          {cards.map((c) => (
            <QuestionCard
              key={c.uid}
              card={c}
              problems={[...problems.get(c.uid)!, ...c.serverErrors]}
              topics={topics}
              topic={topicFor(c)}
              usesDefault={!c.topicId && !c.topic}
              onChange={(patch) => update(c.uid, patch)}
              onRemove={() => setCards((cs) => cs?.filter((x) => x.uid !== c.uid) ?? null)}
            />
          ))}

          <div className="sticky bottom-0 z-10 -mx-4 border-t bg-background/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur sm:mx-0 sm:rounded-xl sm:border">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
              {(
                [
                  ["verify", "Verified"],
                  ["publish", "Published"],
                  ["important", "Important"],
                  ["skipDuplicates", "Skip duplicates"],
                ] as const
              ).map(([k, label]) => (
                <label key={k} className="flex items-center gap-2 text-sm font-medium">
                  <input
                    type="checkbox"
                    checked={opts[k]}
                    onChange={(e) => setOpts((o) => ({ ...o, [k]: e.target.checked }))}
                    className="size-5 rounded accent-[var(--primary)]"
                  />
                  {label}
                </label>
              ))}
              <Button type="button" className="ml-auto" onClick={importAll} disabled={busy || bad > 0 || cards.length === 0}>
                {busy && <LoaderCircle className="animate-spin" />}
                Import {cards.length} question{cards.length === 1 ? "" : "s"}
              </Button>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}

function QuestionCard({
  card,
  problems,
  topics,
  topic,
  usesDefault,
  onChange,
  onRemove,
}: {
  card: Card;
  problems: string[];
  topics: Choice[];
  topic: Choice | undefined;
  usesDefault: boolean;
  onChange: (patch: Partial<Card>) => void;
  onRemove: () => void;
}) {
  const base = `q${card.uid}`;
  const hasProblems = problems.length > 0;
  return (
    <article
      aria-labelledby={`${base}-title`}
      className={cn("rounded-xl border bg-card p-4", hasProblems && "border-danger ring-1 ring-danger/40")}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 id={`${base}-title`} className="font-medium">
          Question {card.index} <span className="text-sm font-normal text-muted-foreground">· line {card.line}</span>
        </h3>
        <Button type="button" variant="ghost" size="sm" onClick={onRemove}>
          <Trash2 /> Remove
        </Button>
      </div>
      {hasProblems && (
        <ul className="mt-2 space-y-0.5 rounded-lg bg-danger-soft p-2.5 text-sm text-danger-soft-foreground" role="alert">
          {problems.map((p, i) => (
            <li key={i} className="flex items-start gap-1.5">
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" /> {p}
            </li>
          ))}
        </ul>
      )}
      <div className="mt-3 space-y-3">
        <div>
          <Label htmlFor={`${base}-q`}>Question</Label>
          <textarea
            id={`${base}-q`}
            value={card.question}
            onChange={(e) => onChange({ question: e.target.value })}
            rows={Math.min(6, Math.max(2, card.question.split("\n").length))}
            className={cn(textareaClass, "mt-1.5")}
          />
        </div>
        <fieldset>
          <legend className="text-sm font-medium">Options (choose the correct one)</legend>
          <div className="mt-1.5 grid grid-cols-[minmax(0,1fr)] gap-2 md:grid-cols-2">
            {card.options.map((o, i) => {
              const letter = "abcd"[i] as "a" | "b" | "c" | "d";
              return (
                <div key={letter} className="flex items-center gap-2">
                  <input
                    type="radio"
                    name={`${base}-answer`}
                    checked={card.answer === letter}
                    onChange={() => onChange({ answer: letter })}
                    aria-label={`Option ${letter.toUpperCase()} is correct`}
                    className="size-5 shrink-0 accent-[var(--success)]"
                  />
                  <span className="w-4 text-sm font-semibold uppercase" aria-hidden="true">{letter}</span>
                  <Input
                    aria-label={`Option ${letter.toUpperCase()}`}
                    value={o}
                    aria-invalid={!o.trim() || undefined}
                    onChange={(e) => {
                      const next = [...card.options] as Card["options"];
                      next[i] = e.target.value;
                      onChange({ options: next });
                    }}
                    className={cn("h-10", card.answer === letter && "border-success")}
                  />
                </div>
              );
            })}
          </div>
        </fieldset>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-3 md:grid-cols-2">
          <div>
            <Label htmlFor={`${base}-exp`}>Explanation</Label>
            <textarea
              id={`${base}-exp`}
              value={card.explanation}
              onChange={(e) => onChange({ explanation: e.target.value })}
              rows={2}
              className={cn(textareaClass, "mt-1.5 text-sm")}
            />
          </div>
          <div>
            <Label htmlFor={`${base}-topic`}>Topic</Label>
            <TopicCombobox
              id={`${base}-topic`}
              className="mt-1.5"
              topics={topics}
              value={topic?.id ?? null}
              invalid={!topic}
              onChange={(t) => onChange({ topicId: t.id })}
            />
            {usesDefault && topic && <p className="mt-1 text-xs text-muted-foreground">Default topic</p>}
          </div>
        </div>
      </div>
    </article>
  );
}
