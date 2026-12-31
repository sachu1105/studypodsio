import { LockKeyhole } from "lucide-react";
import { UnlockTrigger } from "@/components/bundles/unlock-dialog";
import { Button } from "@/components/ui/button";
import type { Lock } from "@/lib/paid";
import { cn } from "@/lib/utils";

/** In place of a story's text, for a reader who hasn't bought it. */
export function UnlockLink({ bundleId, title, className }: { bundleId: string; title: string; className?: string }) {
  return (
    <UnlockTrigger
      bundleId={bundleId}
      href={`/bundles/${bundleId}`}
      className={cn("inline-flex min-h-9 items-center gap-1.5 text-sm font-medium text-primary underline-offset-4 hover:underline", className)}
    >
      <LockKeyhole className="size-4" aria-hidden="true" /> Unlock this story
      <span className="sr-only">: {title}</span>
    </UnlockTrigger>
  );
}

/** At the top of a paid page: what is open, what isn't, and the one price. */
export function UnlockCard({ lock, children, className }: { lock: Lock; children: React.ReactNode; className?: string }) {
  return (
    <section
      aria-label="Unlock"
      className={cn(
        "flex flex-col gap-4 rounded-2xl bg-primary-soft p-5 text-primary-soft-foreground sm:flex-row sm:items-center sm:justify-between sm:p-6",
        className,
      )}
    >
      <div className="flex min-w-0 items-start gap-3">
        <LockKeyhole className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
        <div className="min-w-0">
          <p className="font-medium">Part of {lock.title}</p>
          <p className="mt-0.5 text-sm">{children}</p>
        </div>
      </div>
      <Button asChild className="shrink-0">
        <UnlockTrigger bundleId={lock.id} href={`/bundles/${lock.id}`}>
          Unlock for ₹{lock.priceInr.toLocaleString("en-IN")}
        </UnlockTrigger>
      </Button>
    </section>
  );
}
