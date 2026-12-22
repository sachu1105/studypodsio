import Link from "next/link";
import { ChevronDown, ChevronRight, CornerDownRight, FileQuestion, PenLine } from "lucide-react";
import { SubjectProgress, TopicBadge, TopicTick } from "@/components/syllabus/progress";
import type { SyllabusSubject, SyllabusTopic } from "@/lib/content";
import { cn } from "@/lib/utils";

/** "2.3" for a topic, "2.3.1" for a subtopic. Topics arrive in reading order (each topic, then its subtopics). */
function numbering(topics: SyllabusTopic[], subjectNo: number) {
  const out = new Map<string, string>();
  let t = 0;
  let sub = 0;
  for (const topic of topics) {
    if (topic.parentId) out.set(topic.id, `${subjectNo}.${t}.${++sub}`);
    else {
      sub = 0;
      out.set(topic.id, `${subjectNo}.${++t}`);
    }
  }
  return out;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function SyllabusTree({ examSlug, subjects }: { examSlug: string; subjects: SyllabusSubject[] }) {
  if (subjects.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed p-10 text-center text-muted-foreground">
        The syllabus is being prepared. Check back soon.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {subjects.map((subject, i) => {
        const questions = subject.topics.reduce((n, t) => n + t.questionCount, 0);
        const numbers = numbering(subject.topics, i + 1);
        const mainCount = subject.topics.filter((t) => !t.parentId).length;
        return (
          <details
            key={subject.id}
            id={`subject-${subject.id}`}
            open
            className="group scroll-mt-24 overflow-hidden rounded-2xl border bg-card"
          >
            <summary
              // A stable anchor for the writing section (/descriptive redirects here).
              id={subject.kind === "descriptive" ? "descriptive" : undefined}
              className="flex scroll-mt-24 cursor-pointer list-none items-center gap-4 bg-subtle px-4 py-4 transition-colors select-none hover:bg-muted/60 sm:px-6 [&::-webkit-details-marker]:hidden"
            >
              <span
                className="font-display text-2xl leading-none font-semibold text-primary tabular-nums"
                aria-hidden="true"
              >
                {String(i + 1).padStart(2, "0")}
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="text-[1.0625rem] leading-snug font-semibold">
                  {subject.name}
                  {subject.marks !== null && (
                    <span className="font-normal text-muted-foreground"> · {subject.marks} marks</span>
                  )}
                </span>
                <span className="text-sm text-muted-foreground">
                  {subject.kind === "descriptive"
                    ? plural(mainCount, "writing type", "writing types")
                    : plural(mainCount, "topic", "topics")}
                  {questions > 0 &&
                    ` · ${
                      subject.kind === "descriptive"
                        ? plural(questions, "question", "questions")
                        : plural(questions, "practice question", "practice questions")
                    }`}
                </span>
              </span>
              {subject.kind === "objective" && <SubjectProgress topicIds={subject.topics.map((t) => t.id)} />}
              <span className="grid size-8 shrink-0 place-items-center rounded-full border bg-card text-muted-foreground transition-colors group-hover:text-foreground">
                <ChevronDown className="size-4 transition-transform duration-200 group-open:rotate-180" aria-hidden="true" />
              </span>
            </summary>

            <ul className="divide-y border-t">
              {subject.topics.map((topic, j) => (
                <li key={topic.id}>
                  <Link
                    href={`/exams/${examSlug}/${topic.slug}`}
                    className={cn(
                      "group/topic flex items-center gap-4 py-3.5 pr-4 transition-colors hover:bg-subtle sm:pr-6",
                      topic.parentId ? "min-h-14 pl-10 sm:pl-14" : "min-h-16 pl-4 sm:pl-6",
                    )}
                  >
                    {topic.parentId && <CornerDownRight className="-mr-2 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />}
                    {subject.kind === "objective" ? (
                      <TopicTick topicId={topic.id} />
                    ) : (
                      <PenLine className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
                    )}
                    <span className="flex min-w-0 flex-1 flex-col gap-1">
                      <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                        <span className="text-sm font-medium text-muted-foreground tabular-nums">
                          {numbers.get(topic.id)}
                        </span>
                        <span
                          className={cn(
                            "leading-snug transition-colors group-hover/topic:text-primary",
                            topic.parentId ? "text-[0.9375rem]" : "font-medium",
                          )}
                        >
                          {topic.title}
                        </span>
                        {subject.kind === "objective" && <TopicBadge topicId={topic.id} isFirst={i === 0 && j === 0} />}
                      </span>
                      {(topic.questionCount > 0 || topic.weightageNote) && (
                        <span className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-sm text-muted-foreground">
                          {topic.questionCount > 0 && (
                            <span className="inline-flex items-center gap-1.5">
                              <FileQuestion className="size-3.5" aria-hidden="true" />
                              {subject.kind === "descriptive"
                                ? plural(topic.questionCount, "question", "questions")
                                : plural(topic.questionCount, "practice question", "practice questions")}
                            </span>
                          )}
                          {topic.weightageNote && <span>{topic.weightageNote}</span>}
                        </span>
                      )}
                    </span>
                    <span aria-hidden="true" className="hidden text-sm font-medium text-primary opacity-0 transition-opacity group-hover/topic:opacity-100 sm:inline">
                      Open
                    </span>
                    <ChevronRight
                      className="size-4 shrink-0 text-muted-foreground transition-transform group-hover/topic:translate-x-0.5 group-hover/topic:text-primary"
                      aria-hidden="true"
                    />
                  </Link>
                </li>
              ))}
            </ul>
          </details>
        );
      })}
    </div>
  );
}
