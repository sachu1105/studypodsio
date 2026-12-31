import Link from "next/link";
import { ChevronDown, ChevronRight, CornerDownRight, PenLine } from "lucide-react";
import { SubjectProgress, TopicBadge, TopicTick } from "@/components/syllabus/progress";
import { SubjectDetails } from "@/components/syllabus/subject-details";
import { TopicLinks } from "@/components/syllabus/topic-links";
import type { SyllabusSubject, SyllabusTopic } from "@/lib/content";
import { cn } from "@/lib/utils";

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** How often each topic was asked in the published objective papers. */
export type AskedInPapers = { years: number[]; byTopic: Map<string, number> };

/** The one line under a topic's name. What the papers asked comes first; without papers, what there is to practise. */
function topicFact(topic: SyllabusTopic, subject: SyllabusSubject, asked: AskedInPapers | null) {
  if (subject.kind === "objective" && asked) {
    const n = asked.byTopic.get(topic.id) ?? 0;
    const where = asked.years.length === 1 ? `in ${asked.years[0]}` : `in ${asked.years.length} papers`;
    if (n > 0) return `${n} asked ${where}`;
    // A parent may only be asked through its subtopics, which show their own counts.
    return subject.topics.some((t) => t.parentId === topic.id) ? null : `Not asked ${where}`;
  }
  if (topic.questionCount === 0) return null;
  return subject.kind === "descriptive"
    ? plural(topic.questionCount, "question", "questions")
    : plural(topic.questionCount, "practice question", "practice questions");
}

/** Subjects closed, so the whole exam fits on one screen; each opens to its topics (see SubjectDetails). */
export function SyllabusTree({
  examSlug,
  subjects,
  asked,
}: {
  examSlug: string;
  subjects: SyllabusSubject[];
  asked: AskedInPapers | null;
}) {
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
        const mainCount = subject.topics.filter((t) => !t.parentId).length;
        return (
          <SubjectDetails
            key={subject.id}
            subjectId={subject.id}
            anchors={[`subject-${subject.id}`, ...(subject.kind === "descriptive" ? ["descriptive"] : [])]}
            topicIds={subject.topics.map((t) => t.id)}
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
                </span>
                <span className="text-sm text-muted-foreground">
                  {subject.marks !== null && `${subject.marks} marks · `}
                  {subject.kind === "descriptive"
                    ? plural(mainCount, "writing type", "writing types")
                    : plural(mainCount, "topic", "topics")}
                </span>
              </span>
              {subject.kind === "objective" && <SubjectProgress topicIds={subject.topics.map((t) => t.id)} />}
              <span className="grid size-8 shrink-0 place-items-center rounded-full border bg-card text-muted-foreground transition-colors group-hover:text-foreground">
                <ChevronDown className="size-4 transition-transform duration-200 group-open:rotate-180" aria-hidden="true" />
              </span>
            </summary>

            <ul className="divide-y border-t">
              {subject.topics.map((topic, j) => {
                const fact = topicFact(topic, subject, asked);
                return (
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
                      {fact && <span className="text-sm text-muted-foreground">{fact}</span>}
                    </span>
                    <span aria-hidden="true" className="hidden text-sm font-medium text-primary opacity-0 transition-opacity group-hover/topic:opacity-100 sm:inline">
                      Open
                    </span>
                    <ChevronRight
                      className="size-4 shrink-0 text-muted-foreground transition-transform group-hover/topic:translate-x-0.5 group-hover/topic:text-primary"
                      aria-hidden="true"
                    />
                  </Link>
                  {/* Lined up with the topic's name, after its tick. */}
                  <TopicLinks
                    links={topic.links}
                    topicTitle={topic.title}
                    className={cn("pr-4 pb-4 sm:pr-6", topic.parentId ? "pl-[5.5rem] sm:pl-[6.5rem]" : "pl-14 sm:pl-16")}
                  />
                </li>
                );
              })}
            </ul>
          </SubjectDetails>
        );
      })}
    </div>
  );
}
