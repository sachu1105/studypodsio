"use client";

import * as React from "react";
import { Check, CheckCheck, ExternalLink, Pencil, Plus, RotateCcw, Sparkles, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { CaItemForm, CaQuestionForm, emptyQuestion, type CaQuestionDraft } from "@/components/admin/current-affairs/ca-forms";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { deleteCaItem, deleteCaQuestion, setCaItemStatus } from "@/lib/actions/admin/current-affairs";
import { CA_CATEGORY_LABELS, formatCaWeekday, type CaCategoryKey } from "@/lib/ca/constants";
import { cn } from "@/lib/utils";

export type QueueQuestion = CaQuestionDraft & { id: string; status: "draft" | "published" };
export type QueueItem = {
  id: string;
  title: string;
  summaryMd: string;
  category: CaCategoryKey;
  eventDate: string;
  examTags: string[];
  sourceName: string;
  sourceUrl: string | null;
  status: "draft" | "published" | "rejected";
  createdBy: "ai" | "admin";
  original: { title: string; link: string | null; summary: string; aiReason: string | null; source: string } | null;
  questions: QueueQuestion[];
};

type Status = "draft" | "published" | "rejected";
type Result = { ok: true; message: string } | { ok: false; error: string };

function useRun() {
  const [pending, start] = React.useTransition();
  const run = React.useCallback((fn: () => Promise<Result>, after?: () => void) => {
    start(async () => {
      const r = await fn();
      if (r.ok) {
        toast.success(r.message);
        after?.();
      } else toast.error(r.error);
    });
  }, []);
  return { pending, run };
}

export function CaQueue({ items, status }: { items: QueueItem[]; status: string }) {
  const [selected, setSelected] = React.useState<Set<string>>(new Set());
  const { pending, run } = useRun();

  // Drop selections that are no longer on the page (after approve/reject the list changes).
  const visible = React.useMemo(() => new Set(items.map((i) => i.id)), [items]);
  const chosen = [...selected].filter((id) => visible.has(id));

  const toggle = (id: string, on: boolean) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  if (items.length === 0) {
    return (
      <div className="rounded-xl border border-dashed p-10 text-center text-muted-foreground">
        {status === "draft" ? (
          <>
            No drafts waiting. Write stories from the{" "}
            <a href="/admin/current-affairs/inbox" className="font-medium text-primary hover:underline">
              Inbox
            </a>
            .
          </>
        ) : (
          "Nothing here."
        )}
      </div>
    );
  }

  const groups: { date: string; items: QueueItem[] }[] = [];
  for (const item of items) {
    const g = groups.at(-1);
    if (g && g.date === item.eventDate) g.items.push(item);
    else groups.push({ date: item.eventDate, items: [item] });
  }

  const bulk = (to: Status) =>
    run(
      () => setCaItemStatus({ ids: chosen, status: to }),
      () => setSelected(new Set()),
    );

  return (
    <div className={cn(chosen.length > 0 && "pb-20")}>
      <div className="mb-3 flex items-center gap-3 text-sm">
        <label className="inline-flex items-center gap-2 font-medium">
          <input
            type="checkbox"
            className="size-4 accent-[var(--primary)]"
            checked={chosen.length === items.length}
            onChange={(e) => setSelected(e.target.checked ? new Set(items.map((i) => i.id)) : new Set())}
          />
          Select all on this page
        </label>
      </div>

      <div className="space-y-8">
        {groups.map((g) => (
          <section key={g.date} aria-labelledby={`d-${g.date}`}>
            <h2 id={`d-${g.date}`} className="mb-3 text-sm font-semibold text-muted-foreground">
              {formatCaWeekday(g.date)}
            </h2>
            <div className="space-y-4">
              {g.items.map((item) => (
                <ReviewCard
                  key={item.id}
                  item={item}
                  selected={selected.has(item.id)}
                  onSelect={(on) => toggle(item.id, on)}
                />
              ))}
            </div>
          </section>
        ))}
      </div>

      {chosen.length > 0 && (
        <div
          role="region"
          aria-label="Bulk actions"
          className="fixed inset-x-0 bottom-0 z-40 border-t bg-card/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-lg backdrop-blur lg:left-64"
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-auto text-sm font-medium">{chosen.length} selected</span>
            <Button size="sm" disabled={pending} onClick={() => bulk("published")}>
              <CheckCheck /> Approve selected
            </Button>
            <Button size="sm" variant="outline" disabled={pending} onClick={() => bulk("rejected")}>
              <X /> Reject selected
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>
              Clear
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

const statusBadge: Record<Status, { label: string; variant: "warning" | "success" | "danger" }> = {
  draft: { label: "Draft", variant: "warning" },
  published: { label: "Published", variant: "success" },
  rejected: { label: "Rejected", variant: "danger" },
};

function ReviewCard({
  item,
  selected,
  onSelect,
}: {
  item: QueueItem;
  selected: boolean;
  onSelect: (on: boolean) => void;
}) {
  const [editing, setEditing] = React.useState(false);
  const { pending, run } = useRun();
  const titleId = `ca-${item.id}-title`;
  const setStatus = (to: Status) => run(() => setCaItemStatus({ ids: [item.id], status: to }));

  return (
    <article
      id={`item-${item.id}`}
      // A plain label, not aria-labelledby: the title heading is replaced by the form while editing.
      aria-label={item.title}
      className={cn("rounded-xl border bg-card", selected && "border-primary ring-2 ring-primary/20")}
    >
      <header className="flex flex-wrap items-center gap-2 border-b px-4 py-2.5">
        <input
          type="checkbox"
          className="size-4 accent-[var(--primary)]"
          checked={selected}
          onChange={(e) => onSelect(e.target.checked)}
          aria-label={`Select “${item.title}”`}
        />
        <Badge variant={statusBadge[item.status].variant}>{statusBadge[item.status].label}</Badge>
        <Badge variant="primary">{CA_CATEGORY_LABELS[item.category]}</Badge>
        <Badge variant={item.createdBy === "ai" ? "review" : "neutral"}>
          {item.createdBy === "ai" ? <Sparkles aria-hidden="true" /> : null}
          {item.createdBy === "ai" ? "AI draft" : "Added by admin"}
        </Badge>
        <div className="ml-auto flex flex-wrap gap-1">
          {item.status !== "published" && (
            <Button size="sm" disabled={pending} onClick={() => setStatus("published")}>
              <Check /> Approve
            </Button>
          )}
          {item.status !== "rejected" && (
            <Button size="sm" variant="outline" disabled={pending} onClick={() => setStatus("rejected")}>
              <X /> Reject
            </Button>
          )}
          {item.status !== "draft" && (
            <Button size="sm" variant="ghost" disabled={pending} onClick={() => setStatus("draft")}>
              <RotateCcw /> Back to draft
            </Button>
          )}
          <Button
            size="icon-sm"
            variant="ghost"
            disabled={pending}
            onClick={() => {
              if (window.confirm("Delete this item and its MCQs? This can't be undone.")) run(() => deleteCaItem({ id: item.id }));
            }}
          >
            <Trash2 />
            <span className="sr-only">Delete item</span>
          </Button>
        </div>
      </header>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 p-4 lg:grid-cols-2">
        <section aria-label="Original" className="rounded-lg bg-subtle p-3.5 text-sm">
          <h3 className="mb-1.5 text-xs font-semibold text-muted-foreground">
            Original{item.original ? ` · ${item.original.source}` : ""}
          </h3>
          {item.original ? (
            <>
              <p className="font-medium">
                {item.original.link ? (
                  <a
                    href={item.original.link}
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    className="text-primary underline decoration-primary/30 underline-offset-4 hover:decoration-primary"
                  >
                    {item.original.title}
                    <ExternalLink className="ml-1 inline size-3.5 align-[-2px]" aria-hidden="true" />
                    <span className="sr-only"> (opens the source in a new tab)</span>
                  </a>
                ) : (
                  item.original.title
                )}
              </p>
              {item.original.summary && (
                <p className="mt-2 line-clamp-6 text-muted-foreground">{item.original.summary}</p>
              )}
              {item.original.aiReason && (
                <p className="mt-2 text-xs text-muted-foreground">
                  <span className="font-medium text-foreground">Why the AI kept it:</span> {item.original.aiReason}
                </p>
              )}
            </>
          ) : (
            <p className="text-muted-foreground">
              Written by an admin.{" "}
              {item.sourceUrl ? (
                <a href={item.sourceUrl} target="_blank" rel="noopener noreferrer nofollow" className="text-primary underline underline-offset-4">
                  Open source link
                </a>
              ) : (
                "No source link yet."
              )}
            </p>
          )}
        </section>

        <section aria-label="Summary for students">
          {editing ? (
            <CaItemForm item={item} onDone={() => setEditing(false)} />
          ) : (
            <>
              <div className="flex items-start gap-2">
                <h3 id={titleId} className="flex-1 font-medium">
                  {item.title}
                </h3>
                <Button size="sm" variant="ghost" onClick={() => setEditing(true)}>
                  <Pencil /> Edit
                </Button>
              </div>
              <p className="mt-1.5 text-sm whitespace-pre-line">{item.summaryMd}</p>
              <p className="mt-2 text-xs text-muted-foreground">
                Source: {item.sourceName}
                {item.sourceUrl ? "" : " · no link (needed to publish)"}
                {item.examTags.length ? ` · ${item.examTags.join(", ")}` : ""}
              </p>
            </>
          )}
        </section>
      </div>

      <Questions item={item} />
    </article>
  );
}

function Questions({ item }: { item: QueueItem }) {
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const { pending, run } = useRun();

  return (
    <section aria-label="MCQs" className="border-t px-4 py-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">
          MCQs <span className="font-normal text-muted-foreground">({item.questions.length})</span>
        </h3>
        {editingId !== "new" && (
          <Button size="sm" variant="ghost" onClick={() => setEditingId("new")}>
            <Plus /> Add MCQ
          </Button>
        )}
      </div>

      {item.questions.length === 0 && editingId !== "new" && (
        <p className="text-sm text-muted-foreground">No MCQs.</p>
      )}

      <ol className="space-y-3">
        {item.questions.map((q, i) =>
          editingId === q.id ? (
            <li key={q.id}>
              <CaQuestionForm caItemId={item.id} question={q} onDone={() => setEditingId(null)} />
            </li>
          ) : (
            <li key={q.id} className="text-sm">
              <div className="flex items-start gap-2">
                <p className="flex-1 font-medium">
                  {i + 1}. {q.questionText}
                </p>
                <Button size="icon-sm" variant="ghost" onClick={() => setEditingId(q.id)}>
                  <Pencil />
                  <span className="sr-only">Edit MCQ {i + 1}</span>
                </Button>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  disabled={pending}
                  onClick={() => {
                    if (window.confirm("Delete this MCQ?")) run(() => deleteCaQuestion({ id: q.id }));
                  }}
                >
                  <Trash2 />
                  <span className="sr-only">Delete MCQ {i + 1}</span>
                </Button>
              </div>
              <ul className="mt-1 grid grid-cols-[minmax(0,1fr)] gap-x-4 gap-y-0.5 sm:grid-cols-2">
                {(["a", "b", "c", "d"] as const).map((o) => {
                  const correct = q.correctOption === o;
                  const text = q[`option${o.toUpperCase() as "A" | "B" | "C" | "D"}`];
                  return (
                    <li key={o} className={cn("flex gap-1.5", correct ? "font-medium text-success-soft-foreground" : "text-muted-foreground")}>
                      <span className="uppercase">{o}.</span>
                      <span className="min-w-0">{text}</span>
                      {correct && (
                        <>
                          <Check className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                          <span className="sr-only">(correct)</span>
                        </>
                      )}
                    </li>
                  );
                })}
              </ul>
              {q.explanation && <p className="mt-1 text-xs text-muted-foreground">{q.explanation}</p>}
            </li>
          ),
        )}
        {editingId === "new" && (
          <li>
            <CaQuestionForm caItemId={item.id} question={emptyQuestion} onDone={() => setEditingId(null)} />
          </li>
        )}
      </ol>
    </section>
  );
}
