import Link from "next/link";
import { Fragment } from "react";
import { ArrowRight } from "lucide-react";
import { FeatureCards } from "@/components/home/feature-cards";
import { ConstitutionFinder } from "@/components/constitution/finder";
import { HomeHero } from "@/components/home/home-hero";
import { Prepare } from "@/components/home/prepare";
import { JsonLd } from "@/components/seo/json-ld";
import { SyllabusProgressProvider } from "@/components/syllabus/progress";
import { getExamSyllabus } from "@/lib/content";
import { publicEnv } from "@/lib/env";
import { getFreeQuestions } from "@/lib/free-questions";
import { HOME_COPY_FIELDS } from "@/lib/home-copy";
import { getHomeCopy } from "@/lib/looks";
import { getPyqPapers } from "@/lib/pyq";
import { examHref, features, siteConfig } from "@/lib/site";

export const revalidate = 3600;

export const metadata = { alternates: { canonical: "/" } };

/*
 * One job: get a new student answering a real question within seconds, then show the order to study in.
 * Exam facts (dates, eligibility, pattern, FAQ) live in the exam guide, not here.
 */
export default async function HomePage() {
  const [exam, papers, freeQuestions, copy] = await Promise.all([
    getExamSyllabus(siteConfig.defaultExamSlug),
    getPyqPapers(),
    getFreeQuestions(),
    getHomeCopy(),
  ]);

  const examPath = features.syllabus && exam ? examHref(exam.slug) : null;
  const topics = examPath
    ? exam!.subjects
        .filter((sub) => sub.kind === "objective")
        .flatMap((sub) =>
          sub.topics.map((t) => ({
            id: t.id,
            title: t.title,
            href: `${examPath}/${t.slug}`,
            questionCount: t.questionCount,
          })),
        )
    : [];
  // Nothing on the page may promise papers while none is published.
  const hasPapers = papers.length > 0;
  const hasObjective = papers.some((p) => p.type === "objective");
  const freePapers = papers.filter((p) => p.access === "free").length;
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
        ]}
      />

      <section className="container-page pt-3 sm:pt-6">
        <SyllabusProgressProvider
          examSlug={exam?.slug ?? siteConfig.defaultExamSlug}
          topicOrder={topics.map((t) => t.id)}
        >
          <HomeHero
            questions={freeQuestions}
            topics={topics}
            examPath={examPath}
            hasPapers={hasPapers}
            // Keys, because React checks markup handed from the server to a client component as if it were a list.
            intro={
              <Fragment key="intro">
                {hasObjective && (
                  <Link
                    href="/pyq/analysis"
                    className="group mb-6 hidden items-center gap-2 rounded-full border bg-card py-1 pr-3 pl-1 text-sm text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground sm:inline-flex"
                  >
                    <span className="rounded-full bg-primary-soft px-2.5 py-0.5 text-xs font-semibold text-primary-soft-foreground">
                      {copy.pillTag || HOME_COPY_FIELDS.pillTag.original}
                    </span>
                    {copy.pillText || HOME_COPY_FIELDS.pillText.original}
                    <ArrowRight
                      className="size-3.5 transition-transform group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </Link>
                )}
                <h1 className="text-[1.75rem] leading-[1.08] font-semibold tracking-[-0.035em] sm:text-[3.75rem] sm:leading-[1.02] xl:text-[4.25rem]">
                  <span className="mb-1.5 block text-sm leading-snug font-semibold tracking-normal text-muted-foreground sm:mb-3 sm:text-lg">
                    {copy.eyebrow || `${siteConfig.examSeoName} exam`}
                  </span>
                  <span className="block">{copy.line1 || HOME_COPY_FIELDS.line1.original}</span>{" "}
                  <span className="block text-primary">{copy.line2 || HOME_COPY_FIELDS.line2.original}</span>
                </h1>
                <p className="mt-2 max-w-md text-[0.9375rem] text-pretty text-muted-foreground sm:mt-5 sm:text-lg sm:leading-relaxed">
                  {copy.intro ||
                    (hasPapers ? HOME_COPY_FIELDS.intro.original : "Practise the syllabus topic by topic.")}
                  <span className="hidden sm:inline">
                    {" "}
                    {copy.introMore || HOME_COPY_FIELDS.introMore.original}
                  </span>
                </p>
                <p lang="ml" className="mt-1.5 hidden max-w-md text-muted-foreground sm:block">
                  {copy.malayalam || HOME_COPY_FIELDS.malayalam.original}
                </p>
              </Fragment>
            }
            stats={
              hasPapers && (
                <p
                  key="stats"
                  className="mt-8 hidden items-center gap-6 text-sm text-muted-foreground lg:flex"
                >
                  <Stat
                    value={papers.length}
                    label={papers.length === 1 ? "previous paper" : "previous papers"}
                  />
                  {freePapers > 0 && <Stat value={freePapers} label="free to attempt" />}
                </p>
              )
            }
          />
        </SyllabusProgressProvider>
      </section>

      <Prepare papers={papers} examPath={examPath} syllabus={topics} />

      <section className="container-page pt-14 sm:pt-24" aria-labelledby="constitution-heading">
        <div className="rounded-[2rem] border bg-subtle px-4 py-8 sm:px-10 sm:py-14">
          <div className="mx-auto max-w-2xl text-center">
            <h2 id="constitution-heading" className="text-2xl font-semibold tracking-[-0.03em] text-balance sm:text-4xl">
              Mixing up Article numbers?
            </h2>
            <p className="mt-2 text-pretty text-muted-foreground sm:text-lg">
              Search the Constitution by number or topic. See what the Article says, what changed, and a trick to remember it.
            </p>
            <div className="mt-6">
              <ConstitutionFinder compact placeholder="Type 21A, or “pardon”" />
            </div>
            <div className="mt-4 flex flex-wrap justify-center gap-x-8">
              {[
                { href: "/constitution", label: "See all Articles and test yourself" },
                { href: "/guides/space", label: "Space and missiles guide" },
              ].map((l) => (
                <Link
                  key={l.href}
                  href={l.href}
                  className="inline-flex min-h-11 items-center gap-1.5 font-medium text-primary underline-offset-4 hover:underline"
                >
                  {l.label} <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* The cards are all about the papers. */}
      {hasObjective && (
        <section className="container-page pt-14 sm:pt-24" aria-labelledby="features-heading">
          <div className="max-w-2xl">
            <p className="text-sm font-semibold tracking-wide text-primary uppercase">
              Why StudyPods
            </p>
            <h2
              id="features-heading"
              className="mt-2 text-2xl font-semibold tracking-[-0.03em] sm:text-4xl"
            >
              {copy.whyTitle || HOME_COPY_FIELDS.whyTitle.original}
            </h2>
            <p className="mt-3 hidden text-lg text-pretty text-muted-foreground sm:block">
              {copy.whyText || HOME_COPY_FIELDS.whyText.original}
            </p>
          </div>
          <FeatureCards syllabusHref={examHref(exam?.slug)} studyNotes={features.studyNotes} />
        </section>
      )}
    </>
  );
}

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <span className="flex items-baseline gap-1.5">
      <span className="font-display text-base font-semibold text-foreground tabular-nums">
        {value}
      </span>
      {label}
    </span>
  );
}
