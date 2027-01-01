import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, BarChart3, Sparkles } from "lucide-react";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { TopTopics } from "@/components/pyq/analysis-parts";
import { PaperYearList, ResumePaper } from "@/components/pyq/paper-card";
import { Button } from "@/components/ui/button";
import { getUser } from "@/lib/auth";
import { getPyqAnalysis, getPyqPapers, groupByYear } from "@/lib/pyq";
import { getPaperStatuses, type PaperStatus } from "@/lib/pyq-progress";
import { ownedBundleIds } from "@/lib/tests";
import { defaultOgImage, siteConfig } from "@/lib/site";

const description =
  "Kerala High Court Assistant previous year question papers: attempt each paper as a timed test, browse the questions with answers, and see which topics are asked most.";

export const metadata: Metadata = {
  title: `${siteConfig.examSeoName} Previous Year Question Papers with Answers`,
  description,
  alternates: { canonical: "/pyq" },
  openGraph: { title: `Previous year papers · ${siteConfig.name}`, description, images: [defaultOgImage] },
};

const STEPS = [
  { title: "Attempt it against the clock", body: "Same questions, time and negative marking as the exam." },
  { title: "Go through your mistakes", body: "Every answer is explained and points to a topic." },
  { title: "Study what keeps coming back", body: "See which topics are asked most." },
];

export default async function PyqPage() {
  const [papers, user, analysis] = await Promise.all([getPyqPapers(), getUser(), getPyqAnalysis()]);
  const years = groupByYear(papers);
  const [ownedBundles, statuses] = user
    ? await Promise.all([ownedBundleIds(user.id), getPaperStatuses(user.id)])
    : [new Set<string>(), new Map<string, PaperStatus>()];
  const free = papers.filter((p) => p.access === "free").length;
  const hasPaid = papers.some((p) => p.access === "bundle");
  const span = years.length > 1 ? `, ${years.at(-1)!.year} to ${years[0].year}` : years.length === 1 ? ` from ${years[0].year}` : "";
  const count = `${papers.length} ${papers.length === 1 ? "paper" : "papers"}${span}`;
  const freeNote = free === papers.length ? "all free" : free > 0 ? `${free} free` : "";
  const done = papers.filter((p) => statuses.get(p.id)?.attempts).length;
  // The newest year is already at the top of the list, with its own Resume button.
  const unfinished = papers.find((p) => statuses.get(p.id)?.open && p.year !== years[0].year);

  return (
    <div className="container-page py-8 sm:py-10">
      <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Previous year papers" }]} />
      <header className="mt-4 max-w-3xl">
        <h1 className="text-3xl font-medium sm:text-4xl">Previous year papers</h1>
        <p className="mt-2 text-pretty text-muted-foreground sm:text-lg">
          The real Kerala High Court Assistant papers. Attempt one as a timed test, or read the questions with answers.
        </p>
        {papers.length > 0 && (
          <p className="mt-3 text-sm font-medium">
            {count}
            {freeNote && `, ${freeNote}`}
            {done > 0 && (
              <span className="text-primary">
                {" "}
                · You have done {done} of {papers.length}
              </span>
            )}
          </p>
        )}
      </header>

      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-8 sm:mt-8 lg:grid-cols-[minmax(0,1fr)_20rem] xl:gap-10">
        <div className="min-w-0 space-y-5">
          {unfinished && <ResumePaper paper={unfinished} status={statuses.get(unfinished.id)!} />}
          {years.length === 0 ? (
            <div className="rounded-2xl border border-dashed p-10 text-center text-muted-foreground">
              Papers are being added. Check back soon.
            </div>
          ) : (
            <PaperYearList years={years} ownedBundles={ownedBundles} statuses={statuses} />
          )}
        </div>

        <aside className="space-y-8" aria-label="How to use these papers">
          <section aria-labelledby="how-to-use">
            <h2 id="how-to-use" className="text-lg font-medium">
              How to use a past paper
            </h2>
            <ol className="mt-3 space-y-3">
              {STEPS.map((s, i) => (
                <li key={s.title} className="flex gap-3">
                  <span
                    className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary-soft text-xs font-medium text-primary-soft-foreground tabular-nums"
                    aria-hidden="true"
                  >
                    {i + 1}
                  </span>
                  <div className="min-w-0 text-sm">
                    <p className="font-medium">{s.title}</p>
                    <p className="text-muted-foreground">{s.body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>

          {analysis && analysis.topics.length > 0 && (
            <section aria-labelledby="asked-most">
              <h2 id="asked-most" className="mb-3 text-lg font-medium">
                Asked most
              </h2>
              <TopTopics analysis={analysis} limit={5} />
              <Button asChild variant="soft" className="mt-3 w-full">
                <Link href="/pyq/analysis">
                  <BarChart3 /> Topic-wise analysis
                </Link>
              </Button>
            </section>
          )}

          {hasPaid && (
            <section className="rounded-2xl border bg-card p-5">
              <h2 className="flex items-center gap-2 text-base font-medium">
                <Sparkles className="size-4 text-primary" aria-hidden="true" /> Free and premium
              </h2>
              <ul className="mt-3 space-y-2.5 text-sm leading-relaxed text-muted-foreground">
                <li>
                  <span className="font-medium text-foreground">Free:</span> every question of every paper, and the
                  descriptive papers in full.
                </li>
                <li>
                  <span className="font-medium text-foreground">Premium:</span> timed attempts of the objective papers
                  and the full answer key with explanations. Pay once per pack, no subscription.
                </li>
              </ul>
              <Link
                href="/bundles"
                className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
              >
                See paper packs <ArrowRight className="size-3.5" aria-hidden="true" />
              </Link>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}
