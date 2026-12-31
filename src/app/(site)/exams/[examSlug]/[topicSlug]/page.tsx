import type { Metadata } from "next";
import { defaultOgImage, siteConfig } from "@/lib/site";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { AlertTriangle, ArrowLeft, ArrowRight, BarChart3, ChevronRight, Clock, Download, Eye, FileText, History, ListChecks, Lock } from "lucide-react";
import { MarkdownContent } from "@/components/content/markdown";
import { Notes } from "@/components/content/notes";
import { AiNote } from "@/components/legal/ai-note";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { Practice } from "@/components/practice/practice";
import { WritingTopic } from "@/components/descriptive/writing-topic";
import { TopicLinks } from "@/components/syllabus/topic-links";
import { MarkComplete } from "@/components/topic/mark-complete";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getDb, schema as s } from "@/db";
import { getUser } from "@/lib/auth";
import { getTopicPage, type TopicPageData } from "@/lib/content";
import { getWritingType } from "@/lib/descriptive";
import { JsonLd } from "@/components/seo/json-ld";
import { publicEnv } from "@/lib/env";
import { readingMinutes, splitSections } from "@/lib/markdown";
import { getPracticeQuestions } from "@/lib/practice";
import { getTopicPyqSummary } from "@/lib/pyq";
import { clipText } from "@/lib/utils";

type Params = { params: Promise<{ examSlug: string; topicSlug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { examSlug, topicSlug } = await params;
  const data = await getTopicPage(examSlug, topicSlug);
  if (!data) return { title: "Topic not found" };
  const { sections } = splitSections(data.topic.contentMd);
  const withNotes = hasNotes(data.topic.contentMd);
  const what = withNotes
    ? `${data.subject.name} notes`
    : data.questionCount
      ? `${data.subject.name} ${questionsLabel(data).toLowerCase()}`
      : `${data.subject.name} syllabus topic`;
  const description = withNotes
    ? `${data.topic.title}: ${what}${data.questionCount ? ` and ${data.questionCount} practice questions` : ""} for the ${data.exam.name} exam.${
        sections.length ? ` Covers ${sections.map((x) => x.title).slice(0, 4).join(", ")}.` : ""
      }`
    : `${data.topic.title}: ${data.questionCount ? `${data.questionCount} ${questionsLabel(data).toLowerCase()}` : "a syllabus topic"} for the ${data.exam.name} exam, with answers and explanations.`;
  const url = `/exams/${data.exam.slug}/${data.topic.slug}`;
  return {
    title: `${data.topic.title}: ${what} for ${data.exam.slug === siteConfig.defaultExamSlug ? siteConfig.examSeoName : data.exam.name}`,
    description: clipText(description, 160),
    alternates: { canonical: url },
    openGraph: { type: "article", title: data.topic.title, description: clipText(description, 200), url, images: [defaultOgImage] },
  };
}

function formatSize(bytes: number | null) {
  if (!bytes) return null;
  return bytes > 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.round(bytes / 1024)} KB`;
}

export default async function TopicPage({ params }: Params) {
  const { examSlug, topicSlug } = await params;
  const [data, user, pyq] = await Promise.all([getTopicPage(examSlug, topicSlug), getUser(), getTopicPyqSummary(topicSlug, examSlug)]);
  if (!data) notFound();
  if (data.subject.kind === "descriptive") {
    const writing = await getWritingType(data.topic.slug);
    if (!writing) notFound();
    return <DescriptiveTopic data={data} writing={writing} />;
  }

  const { exam, subject, topic, files, questionCount, prev, next, parent, subtopics } = data;
  const path = `/exams/${exam.slug}/${topic.slug}`;
  const { sections } = splitSections(topic.contentMd);
  const minutes = readingMinutes(topic.contentMd);
  // Notes are optional: a topic without them is just its questions, never an empty notes section.
  const withNotes = hasNotes(topic.contentMd);
  const practiceTitle = questionsLabel(data);
  const shown = Math.min(QUICK_CHECK, questionCount);

  const [questions, progress] = user
    ? await Promise.all([
        getPracticeQuestions(topic.id, QUICK_CHECK),
        getDb()
          .select({ completed: s.topicProgress.completed })
          .from(s.topicProgress)
          .where(and(eq(s.topicProgress.userId, user.id), eq(s.topicProgress.topicId, topic.id))),
      ])
    : [[], []];
  const completed = progress[0]?.completed ?? false;

  return (
    <article className="container-page py-6 sm:py-10">
      <TopicJsonLd data={data} />
      <Breadcrumbs
        items={[
          { label: "Home", href: "/" },
          { label: exam.name, href: `/exams/${exam.slug}` },
          { label: subject.name, href: `/exams/${exam.slug}#subject-${subject.id}` },
          ...(parent ? [{ label: parent.title, href: `/exams/${exam.slug}/${parent.slug}` }] : []),
          { label: topic.title },
        ]}
      />

      <header className="mt-4 mb-8 max-w-3xl">
        <p className="flex flex-wrap items-center gap-2">
          <Badge variant="primary">{subject.name}</Badge>
          {parent && (
            <span className="text-sm text-muted-foreground">
              Part of{" "}
              <Link href={`/exams/${exam.slug}/${parent.slug}`} className="font-medium text-primary hover:underline">
                {parent.title}
              </Link>
            </span>
          )}
        </p>
        <h1 className="mt-3 text-[1.75rem] font-medium leading-tight tracking-tight text-balance sm:text-4xl">
          {topic.title}
        </h1>
        <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
          {withNotes && (
            <span className="inline-flex items-center gap-1.5">
              <Clock className="size-4" aria-hidden="true" /> {minutes} min read
            </span>
          )}
          {questionCount > 0 && (
            <span className="inline-flex items-center gap-1.5">
              <ListChecks className="size-4" aria-hidden="true" />{" "}
              {practiceTitle === QUICK_CHECK_TITLE
                ? `${shown}-question quick check`
                : `${shown} previous year ${shown === 1 ? "question" : "questions"}`}
            </span>
          )}
          {files.length > 0 && (
            <span className="inline-flex items-center gap-1.5">
              <FileText className="size-4" aria-hidden="true" /> {files.length} PDF{files.length > 1 ? "s" : ""}
            </span>
          )}
        </p>
        {topic.weightageNote && <p className="mt-2 text-sm font-medium text-primary">{topic.weightageNote}</p>}
        {pyq && pyq.years.length > 0 && (
          <p className="mt-3 flex flex-wrap items-center gap-1.5 text-sm">
            <History className="size-4 text-muted-foreground" aria-hidden="true" />
            <span className="text-muted-foreground">Asked in</span>
            {pyq.years.map((y) => (
              <Badge key={y} variant="outline">
                {y}
              </Badge>
            ))}
            <span className="text-muted-foreground">
              · averaged <strong className="font-semibold text-foreground">{fmtPct(pyq.avgPct)}</strong> of the paper
            </span>
          </p>
        )}
        <TopicLinks links={topic.links} topicTitle={topic.title} className="mt-5" />
      </header>

      {subtopics.length > 0 && (
        <section aria-labelledby="subtopics-heading" className="mb-10 max-w-3xl">
          <h2 id="subtopics-heading" className="mb-3 text-lg font-medium tracking-tight">
            Subtopics
          </h2>
          <ul className="grid grid-cols-[minmax(0,1fr)] gap-2 sm:grid-cols-2">
            {subtopics.map((st, k) => (
              <li key={st.slug}>
                <Link
                  href={`/exams/${exam.slug}/${st.slug}`}
                  className="group flex items-center gap-3 rounded-xl border bg-card p-3 transition-colors hover:bg-subtle"
                >
                  <span className="grid size-7 shrink-0 place-items-center rounded-full bg-primary-soft text-xs font-semibold text-primary-soft-foreground tabular-nums">
                    {k + 1}
                  </span>
                  <span className="min-w-0 flex-1 font-medium group-hover:text-primary">{st.title}</span>
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

        <div className="grid grid-cols-[minmax(0,1fr)] gap-10 lg:grid-cols-[minmax(0,1fr)_16rem]">
          <div className="min-w-0 space-y-12">
            {withNotes && (
              <section aria-label="Notes">
                <Notes markdown={topic.contentMd} />
                <AiNote about="notes" className="reading mt-6" />
              </section>
            )}

            {files.length > 0 && (
              <section aria-labelledby="pdfs-heading" className="reading">
                <h2 id="pdfs-heading" className="mb-3 text-xl font-medium tracking-tight">
                  PDF notes
                </h2>
                <ul className="divide-y rounded-xl border bg-card">
                  {files.map((f) => (
                    <li key={f.id} className="flex flex-wrap items-center gap-3 p-3 sm:p-4">
                      <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-danger-soft text-danger-soft-foreground">
                        <FileText className="size-5" aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block font-medium leading-snug">{f.title}</span>
                        {formatSize(f.sizeBytes) && (
                          <span className="text-sm text-muted-foreground">PDF · {formatSize(f.sizeBytes)}</span>
                        )}
                      </span>
                      <span className="flex gap-2">
                        <Button asChild variant="outline" size="sm">
                          <a href={`/api/files/${f.id}?from=${encodeURIComponent(path)}`} target="_blank" rel="noopener">
                            <Eye /> View
                          </a>
                        </Button>
                        <Button asChild variant="soft" size="sm">
                          <a href={`/api/files/${f.id}?download&from=${encodeURIComponent(path)}`}>
                            <Download /> Download
                          </a>
                        </Button>
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {questionCount > 0 && (
              <section id="practice" aria-labelledby="practice-heading" className="reading scroll-mt-24">
                <h2 id="practice-heading" className="mb-1 text-xl font-medium tracking-tight">
                  {practiceTitle}
                </h2>
                <p className="mb-5 text-[0.9375rem] text-muted-foreground">
                  {questionCount > QUICK_CHECK
                    ? `${QUICK_CHECK} questions picked from ${
                        practiceTitle === QUICK_CHECK_TITLE ? "this topic" : "previous papers on this topic"
                      }. Pick an answer to see if you're right, with an explanation. Reload for a new set.`
                    : "Pick an answer to see if you're right, with an explanation."}
                </p>
                {user ? (
                  <>
                    <Practice questions={questions} />
                    <AiNote about="answers" className="mt-4" />
                  </>
                ) : (
                  <div className="flex flex-col items-start gap-4 rounded-xl border bg-card p-5 sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-[0.9375rem]">
                      Sign in free to answer {shown} {shown === 1 ? "question" : "questions"} from this topic and track your progress.
                    </p>
                    <Button asChild className="shrink-0">
                      <Link href={`/login?next=${encodeURIComponent(`${path}#practice`)}`}>
                        <Lock /> Sign in to practise
                      </Link>
                    </Button>
                  </div>
                )}
              </section>
            )}

            {pyq && (
              <section id="in-papers" aria-labelledby="papers-heading" className="reading scroll-mt-24">
                <h2 id="papers-heading" className="mb-3 text-xl font-medium tracking-tight">
                  In previous papers
                </h2>
                <div className="rounded-xl border bg-card p-5">
                  <p className="text-[0.9375rem]">
                    {pyq.years.length && pyq.papers === 1
                      ? `${fmtPct(pyq.avgPct)} of the ${pyq.years[0]} paper was on this topic.`
                      : pyq.years.length
                      ? `Asked in ${pyq.years.length} of ${pyq.papers} papers, ${fmtPct(pyq.avgPct)} of each paper on average.`
                      : pyq.papers === 1
                        ? "Not asked in the last paper."
                        : `Not asked in the last ${pyq.papers} papers.`}
                  </p>
                  <div className="mt-4 flex flex-wrap gap-2 *:grow sm:*:grow-0">
                    <Button asChild variant="outline">
                      <Link href="/pyq">
                        <History /> Attempt a paper
                      </Link>
                    </Button>
                    <Button asChild variant="outline">
                      <Link href="/pyq/analysis">
                        <BarChart3 /> Topic analysis
                      </Link>
                    </Button>
                  </div>
                </div>
                {!topic.isStaticGk && (
                  <p className="mt-3 flex items-start gap-2 rounded-xl bg-warning-soft p-3 text-sm text-warning-soft-foreground">
                    <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                    This topic follows current affairs: answers in older papers may be out of date.
                  </p>
                )}
              </section>
            )}

            {user && (withNotes || questionCount > 0) && (
              <div className="reading flex flex-col items-start gap-4 rounded-xl border bg-subtle p-5 sm:flex-row sm:items-center sm:justify-between">
                <p className="font-medium">Finished this topic?</p>
                <MarkComplete topicId={topic.id} initial={completed} />
              </div>
            )}
          </div>

          <aside className="hidden lg:block">
            <div className="sticky top-24 space-y-6">
              {sections.length > 0 && (
                <nav aria-label="On this page">
                  <p className="mb-2 text-sm font-semibold">On this page</p>
                  <ul className="-mx-2.5 space-y-0.5 text-sm">
                    {sections.map((sec) => (
                      <li key={sec.id}>
                        <a
                          href={`#${sec.id}`}
                          className="block rounded-lg px-2.5 py-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                        >
                          {sec.title}
                        </a>
                      </li>
                    ))}
                    {questionCount > 0 && (
                      <li>
                        <a
                          href="#practice"
                          className="block rounded-lg px-2.5 py-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                        >
                          {practiceTitle}
                        </a>
                      </li>
                    )}
                    {pyq && (
                      <li>
                        <a
                          href="#in-papers"
                          className="block rounded-lg px-2.5 py-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                        >
                          In previous papers
                        </a>
                      </li>
                    )}
                  </ul>
                </nav>
              )}
            </div>
          </aside>
        </div>

      <TopicNav examSlug={exam.slug} prev={prev} next={next} />
    </article>
  );
}

/** Tells search engines this is free study material for the exam. */
function TopicJsonLd({ data }: { data: TopicPageData }) {
  const site = publicEnv.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  return (
    <JsonLd
      data={{
        "@context": "https://schema.org",
        "@type": "LearningResource",
        name: `${data.topic.title}: ${data.subject.name} ${hasNotes(data.topic.contentMd) ? "notes" : "questions"}`,
        url: `${site}/exams/${data.exam.slug}/${data.topic.slug}`,
        learningResourceType:
          data.subject.kind === "descriptive" ? "Writing guide" : hasNotes(data.topic.contentMd) ? "Study notes" : "Practice questions",
        educationalLevel: "Competitive exam",
        about: data.topic.title,
        teaches: data.topic.title,
        inLanguage: "en-IN",
        isAccessibleForFree: true,
        dateModified: data.topic.updatedAt,
        educationalAlignment: {
          "@type": "AlignmentObject",
          alignmentType: "educationalSubject",
          targetName: `${data.exam.name} exam: ${data.subject.name}`,
        },
        provider: { "@type": "Organization", name: siteConfig.name, url: site },
      }}
    />
  );
}

/** Questions in a topic's quick check. */
const QUICK_CHECK = 5;
const QUICK_CHECK_TITLE = "Quick check";

/** True when an admin has written notes for the topic. */
function hasNotes(md: string | null | undefined) {
  return Boolean(md?.trim());
}

/** "Previous year questions" when every question on the topic comes from a previous paper. */
function questionsLabel(data: Pick<TopicPageData, "questionCount" | "pyqCount">) {
  return data.questionCount > 0 && data.pyqCount === data.questionCount ? "Previous year questions" : QUICK_CHECK_TITLE;
}

/** Essay, Précis, Letter…: the writing guide inline, then questions to write. Public, like the old /descriptive pages. */
function DescriptiveTopic({ data, writing }: { data: TopicPageData; writing: NonNullable<Awaited<ReturnType<typeof getWritingType>>> }) {
  const { exam, subject, topic, prev, next } = data;
  return (
    <article className="container-page py-6 sm:py-10">
      <TopicJsonLd data={data} />
      <Breadcrumbs
        items={[
          { label: "Home", href: "/" },
          { label: exam.name, href: `/exams/${exam.slug}` },
          { label: subject.name, href: `/exams/${exam.slug}#subject-${subject.id}` },
          { label: topic.title },
        ]}
      />
      <header className="mt-4 mb-8 max-w-3xl">
        <Badge variant="primary">{subject.name}</Badge>
        <h1 className="mt-3 text-[1.75rem] font-medium leading-tight tracking-tight text-balance sm:text-4xl">{topic.title}</h1>
        {writing.type.contentMd && (
          <MarkdownContent className="mt-3 text-muted-foreground">{writing.type.contentMd}</MarkdownContent>
        )}
        {topic.weightageNote && <p className="mt-2 text-sm font-medium text-primary">{topic.weightageNote}</p>}
        <TopicLinks links={topic.links} topicTitle={topic.title} className="mt-5" />
      </header>
      <WritingTopic data={writing} />
      <TopicNav examSlug={exam.slug} prev={prev} next={next} />
    </article>
  );
}

function fmtPct(n: number) {
  return `${n < 10 ? Math.round(n * 10) / 10 : Math.round(n)}%`;
}

function TopicNav({ examSlug, prev, next }: { examSlug: string; prev: TopicPageData["prev"]; next: TopicPageData["next"] }) {
  if (!prev && !next) return null;
  return (
        <nav aria-label="Topic navigation" className="mt-12 grid grid-cols-[minmax(0,1fr)] gap-3 border-t pt-6 sm:grid-cols-2">
          {prev ? (
            <Link
              href={`/exams/${examSlug}/${prev.slug}`}
              className="group flex min-h-16 flex-col justify-center rounded-xl border bg-card px-4 py-3 hover:border-primary/50"
            >
              <span className="inline-flex items-center gap-1 text-sm text-muted-foreground">
                <ArrowLeft className="size-3.5" aria-hidden="true" /> Previous
              </span>
              <span className="font-medium leading-snug group-hover:text-primary">{prev.title}</span>
            </Link>
          ) : (
            <span className="hidden sm:block" />
          )}
          {next && (
            <Link
              href={`/exams/${examSlug}/${next.slug}`}
              className="group flex min-h-16 flex-col items-end justify-center rounded-xl border bg-card px-4 py-3 text-right hover:border-primary/50"
            >
              <span className="inline-flex items-center gap-1 text-sm text-muted-foreground">
                Next <ArrowRight className="size-3.5" aria-hidden="true" />
              </span>
              <span className="font-medium leading-snug group-hover:text-primary">{next.title}</span>
            </Link>
          )}
        </nav>
  );
}
