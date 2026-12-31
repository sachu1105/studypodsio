"use client";

import { LoaderCircle, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

/**
 * The way out of a test without submitting it. Test screens have no header or tab bar, so this is the only one.
 * `save` sends what is not on the server yet and says whether it all got there: nobody leaves with lost answers.
 */
export function ExitTest({
  href,
  save,
  timeLeft,
  disabled,
}: {
  href: string;
  save: () => Promise<boolean>;
  /** Null in practice mode, which has no countdown. */
  timeLeft: string | null;
  disabled?: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);

  async function leave() {
    setLeaving(true);
    if (await save()) return router.push(href);
    setLeaving(false);
    toast.error("Your latest answers aren't saved yet. Check your connection and try again.");
  }

  return (
    <>
      <Button variant="outline" size="sm" className="max-sm:size-9 max-sm:px-0" onClick={() => setOpen(true)} disabled={disabled}>
        <X /> <span className="max-sm:sr-only">Exit</span>
      </Button>
      <Dialog open={open} onOpenChange={(o) => !leaving && setOpen(o)}>
        <DialogContent>
          <DialogTitle>Leave without submitting?</DialogTitle>
          <DialogDescription>
            {timeLeft
              ? `Your answers are kept, but the clock keeps running: ${timeLeft} left. Come back before it ends to continue. After that, your saved answers are submitted.`
              : "Your answers are kept. You can continue for up to 7 days after you started."}
          </DialogDescription>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="outline" onClick={() => void leave()} disabled={leaving}>
              {leaving && <LoaderCircle className="animate-spin" />}
              {leaving ? "Saving…" : "Leave"}
            </Button>
            <Button onClick={() => setOpen(false)} disabled={leaving}>
              Keep working
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
