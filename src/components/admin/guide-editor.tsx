"use client";

import { useEffect, useId, useState } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { textareaClass } from "@/components/admin/form";
import { MarkdownContent } from "@/components/content/markdown";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { saveGuide } from "@/lib/actions/admin/descriptive";
import { cn } from "@/lib/utils";

type Guide = { id?: string; topicId: string; title: string; contentMd: string; sortOrder: number; isPublished: boolean };

const STARTER = `Short introduction: what this type of answer is and what examiners look for.

## Format

1. …

## Step by step

1. …

## Do's and don'ts

| Do | Don't |
| --- | --- |
| … | … |

## Common mistakes

- …

## Worked sample

> …
`;

export function GuideEditor({
  guide,
  types,
  defaultTopicId,
}: {
  guide: Guide | null;
  types: { value: string; label: string }[];
  defaultTopicId?: string;
}) {
  const router = useRouter();
  const uid = useId();
  const [d, setD] = useState<Guide>(
    guide ?? { topicId: defaultTopicId || types[0]?.value || "", title: "", contentMd: STARTER, sortOrder: 0, isPublished: false },
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<"write" | "preview">("write");
  const [dirty, setDirty] = useState(false);

  const set = <K extends keyof Guide>(k: K, v: Guide[K]) => {
    setD((x) => ({ ...x, [k]: v }));
    setDirty(true);
  };

  async function save() {
    if (busy) return;
    setBusy(true);
    const res = await saveGuide({ ...d, id: guide?.id ?? null }).catch(() => null);
    setBusy(false);
    if (!res) return void toast.error("Could not save. Check your connection and try again.");
    setErrors(res.errors ?? {});
    if (!res.ok) return void toast.error(res.message ?? "Please fix the highlighted fields.");
    toast.success(res.message);
    setDirty(false);
    if (!guide?.id && res.id) router.replace(`/admin/descriptive/guides/${res.id}`);
    else router.refresh();
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === "s" || e.key === "Enter")) {
        e.preventDefault();
        void save();
      }
    };
    const onLeave = (e: BeforeUnloadEvent) => {
      if (dirty) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("beforeunload", onLeave);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("beforeunload", onLeave);
    };
  });

  const words = d.contentMd.trim() ? d.contentMd.trim().split(/\s+/).length : 0;

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <div>
          <Label htmlFor={`${uid}-type`}>Writing type</Label>
          <Select
            id={`${uid}-type`}
            className="mt-1.5"
            value={d.topicId}
            onValueChange={(v) => set("topicId", v)}
            options={types}
            invalid={Boolean(errors.topicId)}
          />
          {errors.topicId && <p className="mt-1 text-sm text-danger-soft-foreground">{errors.topicId}</p>}
        </div>
        <div>
          <Label htmlFor={`${uid}-title`}>Title</Label>
          <Input
            id={`${uid}-title`}
            className="mt-1.5"
            value={d.title}
            onChange={(e) => set("title", e.target.value)}
            placeholder="How to write a précis"
            aria-invalid={Boolean(errors.title) || undefined}
          />
          {errors.title && <p className="mt-1 text-sm text-danger-soft-foreground">{errors.title}</p>}
        </div>
      </div>

      <div>
        <div className="flex items-end justify-between gap-3">
          <Label htmlFor={`${uid}-content`}>Guide (Markdown)</Label>
          <div className="flex rounded-lg border bg-muted p-0.5 text-sm lg:hidden" role="tablist" aria-label="Editor view">
            {(["write", "preview"] as const).map((t) => (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={tab === t}
                onClick={() => setTab(t)}
                className={cn("rounded-md px-3 py-1 capitalize", tab === t ? "bg-card shadow-sm" : "text-muted-foreground")}
              >
                {t}
              </button>
            ))}
          </div>
        </div>
        <div className="mt-1.5 grid gap-4 lg:grid-cols-2">
          <div className={cn(tab === "preview" && "max-lg:hidden")}>
            <textarea
              id={`${uid}-content`}
              value={d.contentMd}
              onChange={(e) => set("contentMd", e.target.value)}
              rows={28}
              spellCheck
              aria-invalid={Boolean(errors.contentMd) || undefined}
              aria-describedby={`${uid}-content-hint`}
              className={cn(textareaClass, "font-mono text-sm leading-relaxed")}
            />
            <p id={`${uid}-content-hint`} className="mt-1 text-sm text-muted-foreground">
              ## headings, **bold**, lists, tables (| a | b |), &gt; quotes. {words} words.
            </p>
          </div>
          <div
            className={cn("max-h-[44rem] overflow-y-auto rounded-xl border bg-card p-4 sm:p-5", tab === "write" && "max-lg:hidden")}
            aria-label="Preview"
          >
            {d.contentMd.trim() ? <MarkdownContent>{d.contentMd}</MarkdownContent> : <p className="text-muted-foreground">Nothing to preview yet.</p>}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-4">
        <div className="w-28">
          <Label htmlFor={`${uid}-order`}>Order</Label>
          <Input
            id={`${uid}-order`}
            type="number"
            min={0}
            className="mt-1.5"
            value={d.sortOrder}
            onChange={(e) => set("sortOrder", Number(e.target.value) || 0)}
          />
        </div>
        <label className="mt-6 flex cursor-pointer items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={d.isPublished}
            onChange={(e) => set("isPublished", e.target.checked)}
            className="size-5 rounded accent-[var(--primary)]"
          />
          Published
        </label>
      </div>

      <div className="flex items-center gap-3 border-t pt-4">
        <Button onClick={() => void save()} disabled={busy}>
          {busy && <LoaderCircle className="animate-spin" />} {guide?.id ? "Save guide" : "Create guide"}
        </Button>
        <span className="text-sm text-muted-foreground">
          <kbd className="rounded border px-1 font-mono text-xs">Ctrl</kbd>+<kbd className="rounded border px-1 font-mono text-xs">S</kbd> saves
          {dirty && " · unsaved changes"}
        </span>
      </div>
    </div>
  );
}
