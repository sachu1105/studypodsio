import { MarkdownContent } from "@/components/content/markdown";
import { AiNote } from "@/components/legal/ai-note";
import { cn } from "@/lib/utils";
import { lengthBand } from "./length";

/** The student's answer next to the model answer (stacked on small screens). */
export function AnswerCompare({
  answer,
  words,
  wordLimit,
  modelAnswerMd,
  passageMd,
}: {
  answer: string;
  words: number;
  wordLimit: number | null;
  modelAnswerMd: string;
  passageMd?: string;
}) {
  const band = lengthBand(words, wordLimit);
  return (
    <div className="space-y-4">
      {passageMd?.trim() && (
        <details className="group rounded-2xl border bg-card">
          <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 font-medium sm:px-5 [&::-webkit-details-marker]:hidden">
            Passage
            <span className="text-sm font-normal text-muted-foreground group-open:hidden">Show</span>
            <span className="hidden text-sm font-normal text-muted-foreground group-open:inline">Hide</span>
          </summary>
          <div className="border-t px-4 py-4 text-sm leading-relaxed sm:px-5">
            <MarkdownContent>{passageMd}</MarkdownContent>
          </div>
        </details>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        <section aria-label="Your answer" className="min-w-0 rounded-2xl border bg-card">
          <div className="flex items-center justify-between gap-3 border-b px-4 py-3 sm:px-5">
            <h3 className="font-medium">Your answer</h3>
            <span
              className={cn(
                "text-sm tabular-nums",
                band === "good" ? "text-success-soft-foreground" : band === "far-over" ? "text-danger-soft-foreground" : "text-muted-foreground",
              )}
            >
              {words}
              {wordLimit ? ` / ${wordLimit}` : ""} words
            </span>
          </div>
          {answer.trim() ? (
            <div className="px-4 py-4 leading-relaxed break-words whitespace-pre-wrap sm:px-5">{answer}</div>
          ) : (
            <p className="px-4 py-4 text-muted-foreground sm:px-5">Not answered.</p>
          )}
        </section>
        <section aria-label="Model answer" className="min-w-0 rounded-2xl bg-success-soft/50">
          <div className="border-b border-success/20 px-4 py-3 sm:px-5">
            <h3 className="font-medium">Model answer</h3>
          </div>
          <div className="px-4 py-4 leading-relaxed sm:px-5">
            {modelAnswerMd.trim() ? (
              <>
                <MarkdownContent>{modelAnswerMd}</MarkdownContent>
                <AiNote about="model" className="mt-4" />
              </>
            ) : (
              <p className="text-muted-foreground">There&apos;s no model answer for this question. Check yours against the instructions, the word limit and the marks.</p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
