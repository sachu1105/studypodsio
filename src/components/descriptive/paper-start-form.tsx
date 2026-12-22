"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { ArrowRight, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { startDescriptivePaper } from "@/lib/actions/descriptive";

function Submit({ resume, disabled }: { resume: boolean; disabled: boolean }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" size="lg" className="w-full" disabled={disabled || pending}>
      {pending && <LoaderCircle className="animate-spin" />}
      {resume ? "Resume paper" : "Start paper"} {!pending && <ArrowRight />}
    </Button>
  );
}

export function PaperStartForm({ paperId, resume }: { paperId: string; resume: boolean }) {
  const [agreed, setAgreed] = useState(resume);
  return (
    <form action={startDescriptivePaper} className="mt-5 space-y-4">
      <input type="hidden" name="paperId" value={paperId} />
      {!resume && (
        <label className="flex cursor-pointer items-center gap-3 text-sm">
          <input
            type="checkbox"
            checked={agreed}
            onChange={(e) => setAgreed(e.target.checked)}
            className="size-5 rounded accent-[var(--primary)]"
          />
          <span>I have read the instructions</span>
        </label>
      )}
      <Submit resume={resume} disabled={!agreed} />
    </form>
  );
}
