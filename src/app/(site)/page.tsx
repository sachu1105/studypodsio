import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  BellRing,
  CalendarDays,
  ChevronRight,
  ListChecks,
  Newspaper,
  Timer,
} from "lucide-react";
import { CaHomeWidget } from "@/components/ca/home-widget";
import { FeatureCards } from "@/components/home/feature-cards";
import { KeyDatesTimeline, keyDatesAllPending, NotificationDetails } from "@/components/content/key-dates";
import { OptionButton } from "@/components/practice/option-button";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { JsonLd } from "@/components/seo/json-ld";
import { getExamSyllabus, getSiteSettings } from "@/lib/content";
import { publicEnv } from "@/lib/env";
import { getPyqPapers } from "@/lib/pyq";
import { examHref, features, siteConfig } from "@/lib/site";
import { cn } from "@/lib/utils";

export const revalidate = 3600;

export const metadata = { alternates: { canonical: "/" } };

type Faq = { q: string; a: string };

export default async function HomePage() {
  const [exam, settings, papers] = await Promise.all([
    getExamSyllabus(siteConfig.defaultExamSlug),
    getSiteSettings(),
    getPyqPapers(),
  ]);

  const notes = features.studyNotes;
  const syllabusOn = features.syllabus;
  const freePapers = papers.filter((p) => p.access === "free").length;
  const stats = (
    notes && exam
      ? [
          { label: "topics", value: exam.totals.topics },
          { label: "practice questions", value: exam.totals.questions },
          { label: "previous papers", value: exam.totals.papers },
        ]
      : [
          { label: "previous papers", value: papers.length },
          { label: "free to attempt", value: freePapers },
        ]
  ).filter((s) => s.value > 0);
  const datesPending = keyDatesAllPending(settings.keyDatesMd);
  const faqs = buildFaqs(exam, papers);
  const site = publicEnv.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");

  return (
    <>
      <JsonLd
        data={[
          {
            "@context": "https://schema.org",
            "@type": "WebSite",
            name: siteConfig.name,
            alternateName: `${siteConfig.examSeoName} exam prep`,
            url: `${site}/`,
            description: siteConfig.description,
            inLanguage: "en-IN",
          },
          {
            "@context": "https://schema.org",
            "@type": "EducationalOrganization",
            name: siteConfig.name,
            url: `${site}/`,
            logo: `${site}/icons/icon-512.png`,
            description: siteConfig.description,
          },
          {
            "@context": "https://schema.org",
            "@type": "FAQPage",
            mainEntity: faqs.map((f) => ({
              "@type": "Question",
              name: f.q,
              acceptedAnswer: { "@type": "Answer", text: f.a },
            })),
          },
        ]}
      />
      <section className="container-page pt-4 pb-16 sm:pt-6 sm:pb-24">
        {/* A rounded stage. The preview card is bigger than its column and tilted, so the stage's right and bottom
            edges crop it, as if the app continues past the frame. */}
        <div className="relative isolate overflow-hidden rounded-[2rem] border bg-subtle lg:grid lg:min-h-[36rem] lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(70%_90%_at_100%_100%,var(--primary-soft),transparent_70%)]"
          />

          <div className="flex flex-col items-center px-6 pt-12 text-center sm:px-12 sm:pt-16 lg:items-start lg:py-20 lg:pr-4 lg:pl-14 lg:text-left xl:pl-16">
            <Link
              href={notes ? examHref(exam?.slug) : "/pyq/analysis"}
              className="group inline-flex items-center gap-2 rounded-full border bg-card py-1 pr-3 pl-1 text-sm text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground"
            >
              <span className="rounded-full bg-primary-soft px-2.5 py-0.5 text-xs font-semibold text-primary-soft-foreground">
                2026
              </span>
              {notes ? "See the full syllabus" : "See which topics come up most"}
              <ArrowRight
                className="size-3.5 transition-transform group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </Link>

            <h1 className="mt-6 text-[2.6rem] leading-[1.02] font-semibold tracking-[-0.035em] sm:text-[3.75rem] xl:text-[4.25rem]">
              <span className="mb-3 block text-base leading-snug font-semibold tracking-normal text-muted-foreground sm:text-lg">
                {siteConfig.examSeoName} exam preparation
              </span>
              Prepare calmly.
              <br />
              <span className="text-primary">Pass confidently.</span>
            </h1>
            <p className="mt-5 max-w-md text-lg leading-relaxed text-pretty text-muted-foreground">
              {notes
                ? "Free notes for every topic in the Kerala High Court Assistant syllabus, quick practice, and previous year question papers to attempt in full."
                : "The real Kerala High Court Assistant question papers to attempt in full, with answers and explanations, plus daily Kerala current affairs."}
            </p>
            <p lang="ml" className="mt-1.5 max-w-md text-muted-foreground">
              കേരള ഹൈക്കോടതി അസിസ്റ്റന്റ് പരീക്ഷയ്ക്കായി തയ്യാറെടുക്കാം.
            </p>

            <div className="mt-8 flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
              {notes ? (
                <>
                  <Button asChild size="lg">
                    <Link href={examHref(exam?.slug)}>
                      Start studying free <ArrowRight />
                    </Link>
                  </Button>
                  <Button asChild size="lg" variant="outline">
                    <Link href="/pyq">
                      <Timer /> Previous year papers
                    </Link>
                  </Button>
                </>
              ) : (
                <>
                  <Button asChild size="lg">
                    <Link href="/pyq">
                      Attempt a past paper <ArrowRight />
                    </Link>
                  </Button>
                  <Button asChild size="lg" variant="outline">
                    <Link href="/current-affairs">
                      <Newspaper /> Current affairs
                    </Link>
                  </Button>
                </>
              )}
            </div>

            {stats.length > 0 && (
              <ul className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm text-muted-foreground lg:justify-start">
                {stats.map((s, i) => (
                  <li key={s.label} className="flex items-center gap-6">
                    {i > 0 && (
                      <span
                        className="hidden size-1 rounded-full bg-border sm:block"
                        aria-hidden="true"
                      />
                    )}
                    <span className="flex items-baseline gap-1.5">
                      <span className="font-display text-base font-semibold text-foreground tabular-nums">
                        {s.value}
                      </span>
                      {s.label}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* A real screen from the app (a practice question) instead of a stock illustration. */}
          <figure
            aria-label={
              notes
                ? "Example: a practice question with its explanation"
                : "Example: a previous-paper question in practice mode"
            }
            className="relative mt-12 h-[22rem] sm:h-[26rem] lg:mt-0 lg:h-auto"
          >
            <div
              aria-hidden="true"
              className="absolute top-0 left-6 w-[40rem] origin-top-left [transform:perspective(2200px)_rotateX(16deg)_rotateY(-14deg)_rotateZ(5deg)] sm:left-12 lg:top-[9.5rem] lg:left-6 lg:w-[46rem]"
            >
              <div className="rounded-[1.75rem] border bg-card/70 p-2.5 shadow-2xl shadow-black/10 backdrop-blur">
                <div className="rounded-[1.25rem] border bg-card p-7 text-left">
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <span className="rounded-full bg-primary-soft px-2.5 py-0.5 text-xs font-semibold text-primary-soft-foreground">
                      {notes ? "The Constitution of India" : "Previous paper · practice mode"}
                    </span>
                    <span className="text-muted-foreground tabular-nums">
                      {notes ? "Question 3 of 18" : "Question 3 of 100"}
                    </span>
                  </div>
                  <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-muted">
                    <div className="h-full w-1/6 rounded-full bg-ink" />
                  </div>
                  <p className="mt-6 text-xl font-medium">
                    Which Article of the Constitution guarantees equality before law?
                  </p>
                  <div className="mt-5 grid grid-cols-2 gap-3">
                    <OptionButton letter="a" text="Article 14" state="correct" disabled />
                    <OptionButton letter="b" text="Article 19" state="dimmed" disabled />
                    <OptionButton letter="c" text="Article 21" state="dimmed" disabled />
                    <OptionButton letter="d" text="Article 32" state="dimmed" disabled />
                  </div>
                  <div className="mt-5 rounded-xl bg-success-soft px-4 py-3 text-sm text-success-soft-foreground">
                    <span className="font-semibold">Correct.</span> Article 14 guarantees equality
                    before law and equal protection of the laws to every person in India.
                  </div>
                  <div className="mt-6 flex items-center justify-between border-t pt-5 text-sm">
                    <span className="text-muted-foreground">
                      {notes ? "3 of 18" : "3 of 100"} answered · 3 correct
                    </span>
                    <span className="rounded-full bg-primary px-4 py-2 font-medium text-primary-foreground">
                      Next question
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </figure>
        </div>
      </section>

      <section className="border-y bg-subtle/60" aria-labelledby="features-heading">
        <div className="container-page py-16 sm:py-24">
          <div className="max-w-2xl">
            <p className="text-sm font-semibold tracking-wide text-primary uppercase">
              Why StudyPods
            </p>
            <h2
              id="features-heading"
              className="mt-2 text-3xl font-semibold tracking-[-0.03em] sm:text-4xl"
            >
              Everything for one exam, nothing else
            </h2>
            <p className="mt-3 text-lg text-pretty text-muted-foreground">
              No clutter from other exams. Just what the Kerala High Court Assistant paper asks for.
            </p>
          </div>
          <FeatureCards syllabusHref={examHref(exam?.slug)} studyNotes={notes} />
        </div>
      </section>

      <CaHomeWidget />

      <section className="container-page py-16 sm:py-24" aria-labelledby="glance-heading">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-semibold tracking-wide text-primary uppercase">
              The exam at a glance
            </p>
            <h2
              id="glance-heading"
              className="mt-2 text-3xl font-semibold tracking-[-0.03em] sm:text-4xl"
            >
              Know what&apos;s coming
            </h2>
          </div>
          {syllabusOn && (
            <Link
              href={examHref(exam?.slug)}
              className="group inline-flex items-center gap-1.5 rounded-md font-medium text-primary hover:text-primary-hover"
            >
              Full syllabus
              <ArrowRight
                className="size-4 transition-transform group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </Link>
          )}
        </div>

        <div className="mt-10 grid grid-cols-[minmax(0,1fr)] gap-5 sm:mt-12 lg:grid-cols-5">
          <Card className="flex flex-col overflow-hidden lg:col-span-2">
            <CardHeader className="flex-row items-start gap-3.5">
              <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary-soft text-primary-soft-foreground">
                <CalendarDays className="size-5" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <CardTitle>Key dates</CardTitle>
                <CardDescription className="mt-0.5">From the official notification</CardDescription>
              </div>
              {datesPending && (
                <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-warning-soft px-2.5 py-1 text-xs font-medium text-warning-soft-foreground">
                  <span
                    className="size-1.5 rounded-full bg-current motion-safe:animate-pulse"
                    aria-hidden="true"
                  />
                  Awaiting
                </span>
              )}
            </CardHeader>
            <CardContent className="flex-1 pt-3 pb-7 text-[0.9375rem]">
              <KeyDatesTimeline md={settings.keyDatesMd} />
              <NotificationDetails md={settings.keyDatesMd} className="mt-6" />
            </CardContent>
            <CardFooter className="bg-subtle/70 text-sm text-muted-foreground">
              <BellRing className="size-4 shrink-0 text-primary" aria-hidden="true" />
              <span>
                Always confirm dates on the official recruitment portal.{" "}
                <Link
                  href="/kerala-high-court-assistant"
                  className="font-medium text-primary underline-offset-4 hover:underline"
                >
                  Eligibility, pattern and how to apply
                </Link>
              </span>
            </CardFooter>
          </Card>

          {exam && exam.subjects.length > 0 && (
            <Card className="flex flex-col overflow-hidden lg:col-span-3">
              <CardHeader className="flex-row items-start gap-3.5">
                <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary-soft text-primary-soft-foreground">
                  <ListChecks className="size-5" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <CardTitle>What&apos;s in the syllabus</CardTitle>
                  <CardDescription className="mt-0.5">
                    {exam.totals.subjects} {exam.totals.subjects === 1 ? "subject" : "subjects"} ·{" "}
                    {exam.totals.topics} {exam.totals.topics === 1 ? "topic" : "topics"}
                    {syllabusOn &&
                      exam.totals.questions > 0 &&
                      ` · ${exam.totals.questions} practice questions`}
                  </CardDescription>
                </div>
              </CardHeader>
              <CardContent className="flex-1 px-3 pt-0 sm:px-3">
                <ul className="space-y-1">
                  {exam.subjects.map((sub, i) => {
                    const row = (
                      <>
                        <span
                          className={cn(
                            "w-7 shrink-0 font-display text-xl font-medium text-muted-foreground tabular-nums",
                            syllabusOn && "transition-colors group-hover:text-primary",
                          )}
                          aria-hidden="true"
                        >
                          {String(i + 1).padStart(2, "0")}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span
                            className={cn(
                              "block font-medium",
                              syllabusOn && "transition-colors group-hover:text-primary",
                            )}
                          >
                            {sub.name}
                          </span>
                          <span className="mt-0.5 block truncate text-sm text-muted-foreground">
                            {sub.topics.map((t) => t.title).join(" · ")}
                          </span>
                        </span>
                        <span className="hidden shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap text-muted-foreground tabular-nums sm:inline">
                          {sub.topics.length} {sub.topics.length === 1 ? "topic" : "topics"}
                        </span>
                        {syllabusOn && (
                          <ChevronRight
                            className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary"
                            aria-hidden="true"
                          />
                        )}
                      </>
                    );
                    return (
                      <li key={sub.id}>
                        {syllabusOn ? (
                          <Link
                            href={`${examHref(exam.slug)}#subject-${sub.id}`}
                            className="group flex items-center gap-4 rounded-lg px-2 py-3 transition-colors hover:bg-subtle sm:px-3"
                          >
                            {row}
                          </Link>
                        ) : (
                          // Plain information while the syllabus pages are switched off.
                          <div className="flex items-center gap-4 px-2 py-3 sm:px-3">{row}</div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </CardContent>
              <CardFooter className="justify-end bg-subtle/70 text-sm sm:justify-between">
                <span className="hidden text-muted-foreground sm:inline">
                  {notes ? "Notes and practice for every topic" : "From the official syllabus"}
                </span>
                <Link
                  href={syllabusOn ? examHref(exam.slug) : "/pyq/analysis"}
                  className="group inline-flex items-center gap-1 rounded-md font-medium text-primary hover:text-primary-hover"
                >
                  {syllabusOn ? (
                    "See the full syllabus"
                  ) : (
                    <>
                      <BarChart3 className="size-4" aria-hidden="true" /> Which topics come up most
                    </>
                  )}
                  <ArrowRight
                    className="size-4 transition-transform group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </Link>
              </CardFooter>
            </Card>
          )}
        </div>
      </section>

      <section className="border-t bg-subtle/60" aria-labelledby="faq-heading">
        <div className="container-page grid gap-8 py-16 sm:py-24 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
          <div>
            <p className="text-sm font-semibold tracking-wide text-primary uppercase">Questions</p>
            <h2
              id="faq-heading"
              className="mt-2 text-3xl font-semibold tracking-[-0.03em] sm:text-4xl"
            >
              About the {siteConfig.examSeoName} exam
            </h2>
          </div>
          <div className="space-y-3">
            {faqs.map((f, i) => (
              <details key={f.q} open={i === 0} className="group rounded-2xl border bg-card">
                <summary className="flex cursor-pointer list-none items-center gap-3 p-4 font-medium sm:p-5 [&::-webkit-details-marker]:hidden">
                  <span className="min-w-0 flex-1">{f.q}</span>
                  <ChevronRight
                    className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90"
                    aria-hidden="true"
                  />
                </summary>
                <p className="border-t px-4 py-4 text-[0.9375rem] leading-relaxed text-muted-foreground sm:px-5">
                  {f.a}
                </p>
              </details>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}

/** Common questions about the exam, answered from the site's own data (no made-up facts). */
function buildFaqs(
  exam: Awaited<ReturnType<typeof getExamSyllabus>>,
  papers: Awaited<ReturnType<typeof getPyqPapers>>,
): Faq[] {
  const name = "Kerala High Court Assistant";
  const faqs: Faq[] = [];
  if (exam?.description) faqs.push({ q: `What is the ${name} (HCA) exam?`, a: exam.description });
  const subjects = exam?.subjects ?? [];
  if (subjects.length) {
    const list = subjects
      .map((s) => (s.marks !== null ? `${s.name} (${s.marks} marks)` : s.name))
      .join(", ");
    faqs.push({
      q: `What is the ${name} syllabus?`,
      a: features.studyNotes
        ? `The syllabus has ${subjects.length} parts: ${list}. ${siteConfig.name} has free study notes for each of its ${exam!.totals.topics} topics.`
        : `The syllabus has ${subjects.length} parts: ${list}.`,
    });
  }
  const years = [...new Set(papers.map((p) => p.year))].sort((a, b) => a - b);
  if (years.length) {
    const span = years.length > 1 ? `${years[0]} to ${years.at(-1)}` : String(years[0]);
    faqs.push({
      q: `Where can I find ${name} previous year question papers?`,
      a: `The Previous papers section has the ${name} question papers from ${span}. You can attempt each one as a timed test in exam or practice mode, see the answers, and check which topics come up most.`,
    });
  }
  const paid = papers.some((p) => p.access === "bundle");
  faqs.push({
    q: `Is ${siteConfig.name} free?`,
    a: features.studyNotes
      ? paid
        ? "Yes. The topic notes, quick practice questions and current affairs are free. Some previous year papers are in a low-cost paper bundle."
        : "Yes. The topic notes, quick practice questions, previous year papers and current affairs are all free."
      : paid
        ? "Mostly. Current affairs and some previous year papers are free. The other papers are in a low-cost paper bundle."
        : "Yes. The previous year papers and current affairs are all free.",
  });
  faqs.push({
    q: `How should I prepare for the ${name} exam?`,
    a: features.studyNotes
      ? "Go through the syllabus one topic at a time: read the notes, then take the five-question quick check. Once you have covered a subject, attempt a previous year paper under exam conditions, and keep up with Kerala and national current affairs every day."
      : "Start with a previous year paper in practice mode to see what the exam asks and where you stand. Use the topic-wise analysis to find the topics that come up most and study those first. Then attempt a paper under exam conditions, and keep up with Kerala and national current affairs every day.",
  });
  return faqs;
}
