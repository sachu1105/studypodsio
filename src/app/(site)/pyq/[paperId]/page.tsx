import type { Metadata } from "next";
import { Fragment } from "react";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { BarChart3, Clock, Lock, PenLine, PlayCircle } from "lucide-react";
import { MarkdownContent } from "@/components/content/markdown";
import { AiNote } from "@/components/legal/ai-note";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import {
  ModelAnswerReveal,
  PyqQuestionCard,
  RevealAllButton,
  RevealAllProvider,
} from "@/components/pyq/answer-reveal";
import { QuestionJump, QuestionPanel } from "@/components/pyq/question-jump";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getUser } from "@/lib/auth";
import {
  bundleScope,
  canSeePaperAnswers,
  FREE_ANSWER_PREVIEW,
  getPaperAnswers,
  getPaperModelAnswers,
  getPyqPaper,
  resolvePaperParam,
  type PaperDetail,
} from "@/lib/pyq";
import { paperHref } from "@/lib/pyq-href";
import { cn, fmtNum } from "@/lib/utils";
import { examHref, features } from "@/lib/site";

/** paperId: the paper's slug (2022-objective); an id from an older link redirects to the slug. */
type Props = { params: Promise<{ paperId: string }> };

async function load(param: string) {
  const ref = await resolvePaperParam(param);
  if (!ref) return null;
  const paper = await getPyqPaper(ref.id);
  return paper && { paper, legacyId: ref.legacyId };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const paper = (await load((await params).paperId))?.paper;
  if (!paper) return {};
  return {
    title: `Kerala High Court Assistant ${paper.year} ${paper.type === "objective" ? "Objective" : "Descriptive"} Question Paper${paper.access === "free" ? " with Answers" : ""}`,
    description: `All ${paper.questionCount} questions of the Kerala High Court Assistant ${paper.year} ${paper.type} paper${paper.access === "free" ? ", with answers and explanations" : ""}.`,
    alternates: { canonical: paperHref(paper) },
  };
}

/**
 * Runs of consecutive questions on the same subject, in paper order. A subject can come back later
 * in the paper and form a second run, so each run is keyed by its first question, not its subject.
 */
function groupBySubject(paper: PaperDetail) {
  const groups: {
    key: string;
    subjectId: string;
    name: string;
    questions: PaperDetail["questions"];
  }[] = [];
  for (const q of paper.questions) {
    const last = groups.at(-1);
    if (last?.subjectId === q.subject.id) last.questions.push(q);
    else groups.push({ key: q.id, subjectId: q.subject.id, name: q.subject.name, questions: [q] });
  }
  return groups;
}

export default async function PyqPaperPage({ params }: Props) {
  const found = await load((await params).paperId);
  if (!found) notFound();
  if (found.legacyId) permanentRedirect(paperHref(found.paper));
  const { paper } = found;
  const user = await getUser();
  const canSee = await canSeePaperAnswers(paper, user?.id ?? null);
  const objective = paper.type === "objective";
  // Without the pack, an objective paper still shows the answers to its first few questions as a sample.
  const preview = objective && !canSee ? paper.questions.slice(0, FREE_ANSWER_PREVIEW) : [];
  const lastPreviewId = preview.at(-1)?.id;
  const [answers, models] = canSee
    ? await Promise.all([
        objective ? getPaperAnswers(paper.id) : null,
        objective ? null : getPaperModelAnswers(paper.id),
      ])
    : [
        preview.length
          ? await getPaperAnswers(
              paper.id,
              preview.map((q) => q.id),
            )
          : null,
        null,
      ];
  const unlock = paper.bundle && (
    <Button asChild size="sm">
      <Link href={`/bundles/${paper.bundle.id}`}>
        {paper.bundle.papers.length > 1
          ? `Unlock ${bundleScope(paper.bundle)} for ₹${paper.bundle.priceInr}`
          : `Unlock for ₹${paper.bundle.priceInr}`}
      </Link>
    </Button>
  );
  // Descriptive papers usually have no answer key: then there is nothing to reveal.
  const hasModels = [...(models?.values() ?? [])].some(
    (m) => m.modelAnswerMd.trim() || m.rubric.length > 0,
  );
  const attemptHref = objective
    ? paper.testId
      ? `/tests/${paper.testId}`
      : null
    : `/descriptive/paper/${paper.id}`;

  const groups = groupBySubject(paper);
  const jump =
    objective && paper.questions.length > 10
      ? groups.map((g) => ({ key: g.key, name: g.name, numbers: g.questions.map((q) => q.no) }))
      : null;

  return (
    <div className="container-page py-8 sm:py-10">
      <Breadcrumbs
        items={[
          { label: "Previous year papers", href: "/pyq" },
          { label: `${paper.year} ${objective ? "objective" : "descriptive"}` },
        ]}
      />
      <h1 className="mt-4 text-2xl font-medium tracking-tight sm:text-3xl">{paper.title}</h1>
      <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
        <span>{paper.questionCount} questions</span>
        <span>{fmtNum(paper.totalMarks)} marks</span>
        <span className="inline-flex items-center gap-1">
          <Clock className="size-4" aria-hidden="true" /> {paper.durationMinutes} min
        </span>
        {objective && paper.negativeMark > 0 && (
          <span>−{fmtNum(paper.negativeMark)} per wrong answer</span>
        )}
      </p>
      {paper.sourceNote && (
        <p className="mt-1.5 max-w-3xl text-sm text-pretty text-muted-foreground">
          {paper.sourceNote}
        </p>
      )}

      <RevealAllProvider>
        <div
          className={cn(
            "mt-5",
            jump ? "lg:grid lg:grid-cols-[minmax(0,1fr)_17rem] lg:gap-8" : "max-w-4xl",
          )}
        >
          <div className="min-w-0">
            <div className="sticky top-16 z-10 -mx-4 flex items-center gap-2 border-y bg-background/95 px-4 py-2.5 backdrop-blur max-[374px]:[&>*]:px-3 max-[374px]:[&>*>svg:first-child]:hidden sm:mx-0 sm:rounded-xl sm:border">
              {attemptHref && paper.questionCount > 0 && (
                <Button asChild size="sm">
                  <Link href={attemptHref}>
                    <PlayCircle />
                    <span>
                      Attempt<span className="max-sm:sr-only"> as a timed test</span>
                    </span>
                  </Link>
                </Button>
              )}
              {canSee && paper.questionCount > 0 && (objective || hasModels) && (
                <RevealAllButton label={objective ? "answers" : "model answers"} />
              )}
              {objective && (
                <Button asChild size="sm" variant="ghost" className="max-sm:hidden">
                  <Link href={`${paperHref(paper)}/analysis`}>
                    <BarChart3 /> Analysis
                  </Link>
                </Button>
              )}
              {jump && <QuestionJump groups={jump} className="ml-auto lg:hidden" />}
            </div>

            {objective && canSee && paper.questionCount > 0 && (
              <p className="mt-4">
                Tap an option to check yourself. Nothing is saved or scored here.
              </p>
            )}
            {objective && paper.questionCount > 0 && <AiNote about="answers" className="mt-1" />}
            {!objective && hasModels && <AiNote about="model" className="mt-4" />}

            {!canSee && (
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-primary-soft p-4 text-primary-soft-foreground">
                <p className="flex items-center gap-2">
                  <Lock className="size-4 shrink-0" aria-hidden="true" />
                  {preview.length > 0
                    ? `Answers to Q1–${preview.at(-1)?.no ?? preview.length} are free. The rest, with explanations, are part of ${paper.bundle?.title ?? "a paid pack"}.`
                    : `${objective ? "Answers and explanations" : "Model answers and marking guides"} are part of ${paper.bundle?.title ?? "a paid pack"}.`}
                </p>
                {unlock}
              </div>
            )}

            {paper.questionCount === 0 && (
              <p className="mt-8 rounded-xl border border-dashed p-10 text-center text-muted-foreground">
                Questions are being added.
              </p>
            )}

            {objective &&
              groups.map((g) => (
                <section key={g.key} aria-labelledby={`sec-${g.key}`} className="mt-8">
                  <h2 id={`sec-${g.key}`} className="mb-3 text-lg font-medium">
                    {g.name}{" "}
                    <span className="text-sm font-normal text-muted-foreground">
                      · {g.questions.length} questions
                    </span>
                  </h2>
                  <ol className="space-y-4">
                    {g.questions.map((q) => {
                      const a = answers?.get(q.id);
                      return (
                        <Fragment key={q.id}>
                          <PyqQuestionCard
                            no={q.no}
                            text={q.text}
                            options={q.options}
                            topic={{
                              title: q.topic.title,
                              href:
                                features.syllabus && q.topic.isPublished
                                  ? `/exams/${paper.examSlug}/${q.topic.slug}`
                                  : null,
                            }}
                            outdatedYear={q.isOutdated ? paper.year : null}
                            answer={a?.correct ?? null}
                            explanation={
                              a?.explanationMd ? (
                                <MarkdownContent className="text-sm">
                                  {a.explanationMd}
                                </MarkdownContent>
                              ) : null
                            }
                          />
                          {q.id === lastPreviewId && paper.questions.length > preview.length && (
                            <li className="flex flex-col items-center gap-3 rounded-2xl border border-dashed bg-primary-soft/60 p-5 text-center text-primary-soft-foreground">
                              <Lock className="size-5" aria-hidden="true" />
                              <p className="max-w-md text-sm">
                                That was the free sample. Answers and explanations for the other{" "}
                                {paper.questions.length - preview.length} questions come with{" "}
                                {paper.bundle?.title ?? "the paid pack"}.
                              </p>
                              {unlock}
                            </li>
                          )}
                        </Fragment>
                      );
                    })}
                  </ol>
                </section>
              ))}

            {!objective && (
              <ol className="mt-8 space-y-6">
                {paper.descriptive.map((q, i) => {
                  const m = models?.get(q.id);
                  return (
                    <li key={q.id} className="rounded-2xl border bg-card p-4 sm:p-5">
                      <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                        <span className="font-semibold text-foreground">Q{q.no ?? i + 1}</span>
                        {features.syllabus ? (
                          <Link
                            href={`${examHref()}/${q.writingType.slug}`}
                            className="hover:text-primary hover:underline"
                          >
                            {q.writingType.title}
                          </Link>
                        ) : (
                          <span>{q.writingType.title}</span>
                        )}
                        <Badge>{fmtNum(q.marks)} marks</Badge>
                        {q.wordLimit && <Badge>{q.wordLimit} words</Badge>}
                        {q.suggestedMinutes && <Badge>~{q.suggestedMinutes} min</Badge>}
                      </div>
                      <MarkdownContent className="mt-2">{q.promptMd}</MarkdownContent>
                      {q.passageMd && (
                        <div className="mt-3 rounded-lg bg-subtle p-3 sm:p-4">
                          <MarkdownContent className="text-sm">{q.passageMd}</MarkdownContent>
                        </div>
                      )}
                      <div className="mt-3 flex flex-wrap gap-2">
                        <Button asChild size="sm" variant="outline">
                          <Link href={`/descriptive/write/${q.id}`}>
                            <PenLine /> Write your answer
                          </Link>
                        </Button>
                      </div>
                      {m && (m.modelAnswerMd || m.rubric.length > 0) && (
                        <ModelAnswerReveal>
                          {m.modelAnswerMd && (
                            <MarkdownContent className="text-sm">{m.modelAnswerMd}</MarkdownContent>
                          )}
                          {m.rubric.length > 0 && (
                            <div className="mt-3">
                              <p className="text-sm font-medium">How it is marked</p>
                              <ul className="mt-1 space-y-1 text-sm">
                                {m.rubric.map((r, j) => (
                                  <li key={j} className="flex justify-between gap-3">
                                    <span>{r.point}</span>
                                    <span className="shrink-0 text-muted-foreground tabular-nums">
                                      {fmtNum(r.marks)}
                                    </span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </ModelAnswerReveal>
                      )}
                    </li>
                  );
                })}
              </ol>
            )}
          </div>
          {jump && <QuestionPanel groups={jump} className="max-lg:hidden" />}
        </div>
      </RevealAllProvider>
    </div>
  );
}
