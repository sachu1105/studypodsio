"use client";

import { Check, Circle } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { setTopicCompleted } from "@/lib/actions/progress";
import { cn } from "@/lib/utils";

export function MarkComplete({
  topicId,
  initial,
  className,
}: {
  topicId: string;
  initial: boolean;
  className?: string;
}) {
  const [done, setDone] = useState(initial);
  const [pending, startTransition] = useTransition();

  function toggle() {
    const next = !done;
    setDone(next); // optimistic
    startTransition(async () => {
      const res = await setTopicCompleted({ topicId, completed: next });
      if (!res.ok) {
        setDone(!next);
        toast.error(res.error);
      } else if (next) {
        toast.success("Nice work! Topic marked as complete.");
      }
    });
  }

  return (
    <Button
      type="button"
      onClick={toggle}
      disabled={pending}
      variant={done ? "soft" : "primary"}
      aria-pressed={done}
      className={cn(
        done && "bg-success-soft text-success-soft-foreground hover:bg-success-soft/80",
        className,
      )}
    >
      {done ? <Check /> : <Circle />}
      {done ? "Completed" : "Mark as complete"}
    </Button>
  );
}
