import type { Metadata } from "next";
import { defaultOgImage, siteConfig } from "@/lib/site";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, CalendarDays, Timer } from "lucide-react";
import { KeyDatesTimeline, NotificationDetails } from "@/components/content/key-dates";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { OverallProgress, SyllabusProgressProvider } from "@/components/syllabus/progress";
import { SyllabusTree } from "@/components/syllabus/syllabus-tree";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getActiveExams, getExamSyllabus, getSiteSettings } from "@/lib/content";
import { getPyqAnalysis } from "@/lib/pyq";
import { clipText } from "@/lib/utils";

export const revalidate = 3600;

type Params = { params: Promise<{ examSlug: string }> };

export async function generateStaticParams() {
  const exams = await getActiveExams();
  return exams.map((e) => ({ examSlug: e.slug }));
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { examSlug } = await params;
  const exam = await getExamSyllabus(examSlug);
  if (!exam) return { title: "Exam not found" };
  const name = exam.slug === siteConfig.defaultExamSlug ? siteConfig.examSeoName : exam.name;
  const title = `${name} Syllabus & Previous Year Questions`;
  return {
    title,
    description: clipText(exam.description, 160),
    alternates: { canonical: `/exams/${exam.slug}` },
    openGraph: { title, description: clipText(exam.description, 200), url: `/exams/${exam.slug}`, images: [defaultOgImage] },
  };
}

export default async function ExamPage({ params }: Params) {
  const { examSlug } = await params;
  const [exam, settings, analysis] = await Promise.all([
    getExamSyllabus(examSlug),
    getSiteSettings(),
    getPyqAnalysis(examSlug),
  ]);
  if (!exam) notFound();

  const firstTopic = exam.subjects.find((x) => x.kind === "objective")?.topics[0];
  // Progress ticks are for the objective topics; descriptive topics are writing guides.
  const progressTopics = exam.subjects.filter((sub) => sub.kind === "objective").flatMap((sub) =>
    sub.topics.map((t) => ({ id: t.id, title: t.title, href: `/exams/${exam.slug}/${t.slug}` })),
  );
  const asked = analysis?.years.length
    ? {
        years: analysis.years.map((y) => y.year),
        byTopic: new Map(analysis.topics.map((t) => [t.id, t.total])),
      }
    : null;
  const stats = [
    { label: "Subjects", value: exam.totals.subjects },
    { label: "Topics", value: exam.totals.topics },
    { label: "Practice Qs", value: exam.totals.questions },
    { label: "Past papers", value: exam.totals.papers },
  ];

  return (
    <SyllabusProgressProvider examSlug={exam.slug} topicOrder={progressTopics.map((t) => t.id)}>
      <div className="border-b bg-subtle">
        <div className="container-page py-8 sm:py-12">
          <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: exam.name }]} />
          <h1 className="mt-4 text-3xl font-medium tracking-tight text-balance sm:text-4xl">{exam.name}</h1>
          <p className="mt-3 max-w-2xl text-lg text-muted-foreground text-pretty">{exam.description}</p>

          <dl className="mt-8 grid max-w-xl grid-cols-4 gap-3 sm:gap-6">
            {stats.map((s) => (
              <div key={s.label} className="flex flex-col">
                <dt className="text-xs leading-snug text-muted-foreground sm:text-sm">{s.label}</dt>
                <dd className="order-first font-display text-2xl font-medium tabular-nums sm:text-3xl">{s.value}</dd>
              </div>
            ))}
          </dl>

          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            {firstTopic && (
              <Button asChild size="lg">
                <Link href={`/exams/${exam.slug}/${firstTopic.slug}`}>
                  Start with topic 1 <ArrowRight />
                </Link>
              </Button>
            )}
            <Button asChild size="lg" variant="outline">
              <Link href="/pyq">
                <Timer /> Previous year papers
              </Link>
            </Button>
          </div>
        </div>
      </div>

      <div className="container-page grid grid-cols-[minmax(0,1fr)] gap-8 py-8 sm:py-10 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-10">
        <section aria-labelledby="syllabus-heading" className="min-w-0">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
            <h2 id="syllabus-heading" className="text-2xl font-semibold tracking-[-0.025em]">
              Syllabus
            </h2>
            <p className="text-sm text-muted-foreground">
              Open a subject, then choose a topic to practise.
            </p>
          </div>
          {/* On phones the sidebar sits below the syllabus, so show "Continue" up here instead. */}
          <OverallProgress topics={progressTopics} testsHref="/pyq" className="mb-5 lg:hidden" />
          <SyllabusTree examSlug={exam.slug} subjects={exam.subjects} asked={asked} />
        </section>

        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <OverallProgress topics={progressTopics} testsHref="/pyq" className="hidden lg:block" />
          <Card className="rounded-2xl">
            <CardHeader className="flex-row items-center gap-2.5 pb-4">
              <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary-soft text-primary-soft-foreground">
                <CalendarDays className="size-4" aria-hidden="true" />
              </span>
              <CardTitle className="text-base">Key dates</CardTitle>
            </CardHeader>
            <CardContent className="text-[0.9375rem]">
              <KeyDatesTimeline md={settings.keyDatesMd} compact />
              <NotificationDetails md={settings.keyDatesMd} className="mt-5" />
              <Link
                href="/kerala-high-court-assistant"
                className="mt-5 inline-flex items-center gap-1 text-sm font-medium text-primary underline-offset-4 hover:underline"
              >
                Full exam guide: eligibility, pattern, how to apply <ArrowRight className="size-3.5" aria-hidden="true" />
              </Link>
            </CardContent>
          </Card>
          {exam.totals.papers > 0 && (
            <Link
              href="/pyq"
              className="group flex items-center gap-4 rounded-2xl border bg-card p-5 transition-colors hover:border-primary/40"
            >
              <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary-soft-foreground">
                <Timer className="size-5" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">Previous year papers</span>
                <span className="block text-sm text-muted-foreground">
                  {exam.totals.papers} {exam.totals.papers === 1 ? "paper" : "papers"} to attempt in full
                </span>
              </span>
              <ArrowRight
                className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary"
                aria-hidden="true"
              />
            </Link>
          )}
        </aside>
      </div>
    </SyllabusProgressProvider>
  );
}
