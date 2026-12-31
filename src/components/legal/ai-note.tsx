import Link from "next/link";
import { cn } from "@/lib/utils";

const TEXT = {
  answers: "Answers and explanations are prepared with the help of AI and may contain mistakes.",
  model: "Model answers and marking points are prepared with the help of AI. Treat them as a guide, not an official key.",
  notes: "These notes are prepared with the help of AI and may contain mistakes.",
  news: "Summaries are written with the help of AI and may contain mistakes. Check the source named under each story.",
} as const;

/** The small "made with the help of AI" line. Once per page, next to the content it is about. */
export function AiNote({ about, className }: { about: keyof typeof TEXT; className?: string }) {
  return (
    <p className={cn("text-sm text-pretty text-muted-foreground", className)}>
      {TEXT[about]}{" "}
      <Link href="/disclaimer" className="whitespace-nowrap underline underline-offset-4 hover:text-foreground print:hidden">
        How we use AI
      </Link>
    </p>
  );
}
