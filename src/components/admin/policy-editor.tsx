"use client";

import { useEffect, useId, useState } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { textareaClass } from "@/components/admin/form";
import { MarkdownContent } from "@/components/content/markdown";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { savePolicy } from "@/lib/actions/admin/policies";
import type { PolicySlug } from "@/lib/legal/defaults";
import { applyPayments } from "@/lib/legal/text";
import { cn } from "@/lib/utils";

type Text = { intro: string; bodyMd: string };
const same = (a: Text, b: Text) => a.intro === b.intro && a.bodyMd === b.bodyMd;

export function PolicyEditor({
  slug,
  saved: initial,
  original,
  payments,
}: {
  slug: PolicySlug;
  saved: Text;
  /** The built-in text, to go back to. */
  original: Text;
  /** Whether the site takes real payments: the preview shows what students see now. */
  payments: boolean;
}) {
  const router = useRouter();
  const uid = useId();
  const [saved, setSaved] = useState(initial);
  const [d, setD] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<"write" | "preview">("write");
  const dirty = !same(d, saved);

  async function save() {
    if (busy) return;
    const sent = d;
    setBusy(true);
    const res = await savePolicy({ slug, ...sent }).catch(() => null);
    setBusy(false);
    if (!res) return void toast.error("Could not save. Check your connection and try again.");
    setErrors(res.errors ?? {});
    if (!res.ok) return void toast.error(res.message ?? "Please fix the highlighted fields.");
    toast.success(res.message);
    setSaved(sent);
    router.refresh();
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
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

  const error = (name: keyof Text) =>
    errors[name] && (
      <p id={`${uid}-${name}-error`} role="alert" className="mt-1 text-sm text-danger-soft-foreground">
        {errors[name]}
      </p>
    );

  return (
    <div className="space-y-5">
      <div>
        <Label htmlFor={`${uid}-intro`}>Introduction</Label>
        <textarea
          id={`${uid}-intro`}
          rows={2}
          value={d.intro}
          onChange={(e) => setD({ ...d, intro: e.target.value })}
          aria-invalid={Boolean(errors.intro) || undefined}
          aria-describedby={errors.intro ? `${uid}-intro-error` : undefined}
          className={cn(textareaClass, "mt-1.5")}
        />
        {error("intro")}
      </div>

      <div>
        <div className="flex items-end justify-between gap-3">
          <Label htmlFor={`${uid}-body`}>Text (Markdown)</Label>
          <div className="flex rounded-lg border bg-muted p-0.5 text-sm lg:hidden" role="group" aria-label="Editor view">
            {(["write", "preview"] as const).map((t) => (
              <button
                key={t}
                type="button"
                aria-pressed={tab === t}
                onClick={() => setTab(t)}
                className={cn("rounded-md px-3 py-1 capitalize", tab === t ? "bg-card shadow-sm" : "text-muted-foreground")}
              >
                {t}
              </button>
            ))}
          </div>
        </div>
        <div className="mt-1.5 grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
          <div className={cn(tab === "preview" && "max-lg:hidden")}>
            <textarea
              id={`${uid}-body`}
              rows={28}
              spellCheck
              value={d.bodyMd}
              onChange={(e) => setD({ ...d, bodyMd: e.target.value })}
              aria-invalid={Boolean(errors.bodyMd) || undefined}
              aria-describedby={errors.bodyMd ? `${uid}-bodyMd-error` : `${uid}-body-hint`}
              className={cn(textareaClass, "font-mono text-sm leading-relaxed")}
            />
            {error("bodyMd")}
            <p id={`${uid}-body-hint`} className="mt-1 text-sm text-muted-foreground">
              ## heading, **bold**, - list, [link text](/feedback). Text between [payments] and [/payments] shows only while
              Razorpay payments are on.
            </p>
          </div>
          <section
            aria-label="Preview"
            // Focusable, so the preview can be scrolled from the keyboard.
            tabIndex={0}
            className={cn("max-h-[44rem] overflow-y-auto rounded-xl border bg-card p-4 sm:p-5", tab === "write" && "max-lg:hidden")}
          >
            <p className="mb-6 text-muted-foreground">{d.intro}</p>
            <MarkdownContent>{applyPayments(d.bodyMd, payments)}</MarkdownContent>
          </section>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 border-t pt-4">
        <Button onClick={() => void save()} disabled={busy || !dirty}>
          {busy && <LoaderCircle className="animate-spin" />} Save policy
        </Button>
        {!same(d, original) && (
          <Button variant="ghost" onClick={() => setD(original)} disabled={busy}>
            <RotateCcw /> Bring back the original text
          </Button>
        )}
        {dirty && (
          <span role="status" className="text-sm text-muted-foreground">
            Unsaved changes
          </span>
        )}
      </div>
    </div>
  );
}
