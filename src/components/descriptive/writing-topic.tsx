import Link from "next/link";
import { BookOpen, ChevronDown, FileText, Lock, PenLine } from "lucide-react";
import { MarkdownContent } from "@/components/content/markdown";
import { AiNote } from "@/components/legal/ai-note";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { DescriptiveQuestionCard, getWritingType } from "@/lib/descriptive";
import { fmtNum } from "@/lib/utils";

type WritingData = NonNullable<Awaited<ReturnType<typeof getWritingType>>>;

/**
 * A descriptive topic (Essay, Précis, Letter…) on its syllabus page: how to write it, inline, then the
 * questions to write, previous-paper ones first. Writing happens on /descriptive/write/[id].
 */
export function WritingTopic({ data }: { data: WritingData }) {
  const { guides, questions } = data;
  const important = questions.filter((q) => q.isImportant);
  const fromPapers = questions.filter((q) => q.paper && !q.isImportant);
  const practice = questions.filter((q) => !q.paper && !q.isImportant);

  return (
    <div className="reading space-y-12">
      <section id="guide" aria-labelledby="guide-heading" className="scroll-mt-24">
        <h2 id="guide-heading" className="text-xl font-medium tracking-tight">
          How to write it
        </h2>
        {guides.length === 0 ? (
          <p className="mt-3 rounded-xl border border-dashed p-6 text-muted-foreground">
            The guide for this is being written. Check back soon.
          </p>
        ) : (
          <div className="mt-4 space-y-3">
            {guides.map((g, i) => (
              <details key={g.id} id={`guide-${g.id}`} open={i === 0} className="group scroll-mt-24 rounded-2xl border bg-card">
                <summary className="flex cursor-pointer list-none items-center gap-3 p-4 sm:p-5 [&::-webkit-details-marker]:hidden">
                  <BookOpen className="size-5 shrink-0 text-primary" aria-hidden="true" />
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">{g.title}</span>
                    <span className="block text-sm text-muted-foreground">{g.minutes} min read</span>
                  </span>
                  <ChevronDown className="size-5 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden="true" />
                </summary>
                <div className="border-t px-4 py-5 sm:px-5">
                  <MarkdownContent>{g.contentMd}</MarkdownContent>
                </div>
              </details>
            ))}
            <AiNote about="notes" />
          </div>
        )}
      </section>

      <QuestionSection id="important" title="Important questions" hint="Likely to be asked. Start here." questions={important} />
      <QuestionSection
        id="pyq"
        title="From previous papers"
        hint="Asked in the real exam. Write your answer, then compare with the model answer."
        questions={fromPapers}
      />
      <QuestionSection id="practice" title="More to practise" questions={practice} />

      {questions.length === 0 && (
        <p className="rounded-xl border border-dashed p-8 text-center text-muted-foreground">
          Questions to practise are being added. Check back soon.
        </p>
      )}
    </div>
  );
}

function QuestionSection({ id, title, hint, questions }: { id: string; title: string; hint?: string; questions: DescriptiveQuestionCard[] }) {
  if (!questions.length) return null;
  return (
    <section id={id} aria-labelledby={`${id}-heading`} className="scroll-mt-24">
      <h2 id={`${id}-heading`} className="text-xl font-medium tracking-tight">
        {title} <span className="text-base font-normal text-muted-foreground">({questions.length})</span>
      </h2>
      {hint && <p className="mt-1 text-sm text-muted-foreground">{hint}</p>}
      <ul className="mt-4 space-y-3">
        {questions.map((q) => (
          <QuestionCard key={q.id} q={q} />
        ))}
      </ul>
    </section>
  );
}

function QuestionCard({ q }: { q: DescriptiveQuestionCard }) {
  const locked = q.paper?.access === "bundle";
  return (
    <li className="rounded-2xl border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        {q.paper && (
          <Badge variant="primary">
            {q.paper.year} paper{q.pyqQuestionNo ? ` · Q${q.pyqQuestionNo}` : ""}
          </Badge>
        )}
        {q.isImportant && <Badge variant="review">Important</Badge>}
        <Badge>{fmtNum(q.marks)} marks</Badge>
        {q.wordLimit && <Badge>{q.wordLimit} words</Badge>}
        {q.hasPassage && (
          <Badge variant="outline">
            <FileText /> Passage
          </Badge>
        )}
      </div>
      <MarkdownContent className="mt-3 line-clamp-4">{q.promptMd}</MarkdownContent>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Button asChild size="sm" variant={locked ? "outline" : "primary"}>
          <Link href={`/descriptive/write/${q.id}`}>
            {locked ? <Lock /> : <PenLine />} Write your answer
          </Link>
        </Button>
        {q.suggestedMinutes && <span className="text-sm text-muted-foreground">~{q.suggestedMinutes} min</span>}
      </div>
    </li>
  );
}
