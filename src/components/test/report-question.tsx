"use client";

import { Flag, LoaderCircle } from "lucide-react";
import { useId, useState } from "react";
import { toast } from "sonner";
import { textareaClass } from "@/components/admin/form";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { reportQuestion } from "@/lib/actions/tests";
import { REPORT_REASONS } from "@/lib/test-modes";
import { cn } from "@/lib/utils";

/** "Report an error in this question": stored for an admin to review. */
export function ReportQuestion({
  questionId,
  attemptId,
  className,
}: {
  questionId: string;
  attemptId?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<keyof typeof REPORT_REASONS | "">("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const id = useId();

  async function send() {
    if (!reason) return;
    setBusy(true);
    try {
      const res = await reportQuestion({ questionId, attemptId, reason, message });
      if (res.ok) {
        toast.success(res.message);
        setOpen(false);
        setReason("");
        setMessage("");
      } else toast.error(res.message);
    } catch {
      toast.error("Couldn't send the report. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn("inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground hover:underline", className)}
      >
        <Flag className="size-3.5" aria-hidden="true" /> Report an error in this question
      </button>
      <Dialog open={open} onOpenChange={(o) => !busy && setOpen(o)}>
        <DialogContent>
          <DialogTitle>Report a problem</DialogTitle>
          <DialogDescription>We check every report. Thanks for helping keep the questions right.</DialogDescription>
          <fieldset>
            <legend className="sr-only">What is wrong?</legend>
            <div className="space-y-1.5">
              {(Object.entries(REPORT_REASONS) as [keyof typeof REPORT_REASONS, string][]).map(([k, label]) => (
                <label key={k} className={cn("flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 text-sm", reason === k && "border-foreground bg-muted")}>
                  <input type="radio" name={`${id}-reason`} checked={reason === k} onChange={() => setReason(k)} className="size-4 accent-[var(--primary)]" />
                  {label}
                </label>
              ))}
            </div>
          </fieldset>
          <div>
            <label htmlFor={`${id}-msg`} className="text-sm font-medium">
              Details <span className="font-normal text-muted-foreground">(optional)</span>
            </label>
            <textarea
              id={`${id}-msg`}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              maxLength={1000}
              rows={3}
              className={cn(textareaClass, "mt-1.5 text-sm")}
              placeholder="e.g. The answer should be C because…"
            />
          </div>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="outline" onClick={() => setOpen(false)} disabled={busy}>
              Cancel
            </Button>
            <Button onClick={send} disabled={!reason || busy}>
              {busy && <LoaderCircle className="animate-spin" />} Send report
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
