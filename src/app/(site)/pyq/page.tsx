import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, BarChart3, CheckCircle2, FileStack, PlayCircle, Sparkles } from "lucide-react";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { PaperYearList } from "@/components/pyq/paper-card";
import { Button } from "@/components/ui/button";
import { getUser } from "@/lib/auth";
import { getPyqPapers, groupByYear } from "@/lib/pyq";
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
  {
    icon: PlayCircle,
    title: "Attempt it like the real exam",
    body: "Same questions, same time limit, same negative marking. Your score shows where you stand today.",
  },
  {
    icon: CheckCircle2,
    title: "Go through every answer",
    body: "Look at what you got wrong and why. Each mistake points to a topic to read again.",
  },
  {
    icon: BarChart3,
    title: "See what keeps coming back",
    body: "Topic-wise analysis shows which parts of the syllabus are asked most, so you study those first.",
  },
];

export default async function PyqPage() {
  const [papers, user] = await Promise.all([getPyqPapers(), getUser()]);
  const years = groupByYear(papers);
  // Signed-in students see "Unlocked" on papers from bundles they own instead of the price.
  const ownedBundles = user ? await ownedBundleIds(user.id) : new Set<string>();
  const free = papers.filter((p) => p.access === "free").length;
  const hasPaid = papers.some((p) => p.access === "bundle");
  const span =
    years.length > 1 ? `${years.at(-1)!.year} to ${years[0].year}` : years.length === 1 ? `${years[0].year}` : null;

  return (
    <div className="container-page py-8 sm:py-12">
      <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Previous year papers" }]} />
      <header className="mt-5 max-w-3xl">
        {papers.length > 0 && (
          <p className="inline-flex items-center gap-2 rounded-full border bg-card px-3 py-1 text-sm text-muted-foreground">
            <FileStack className="size-4 text-primary" aria-hidden="true" />
            {papers.length} {papers.length === 1 ? "paper" : "papers"}
            {span && ` from ${span}`}
            {free > 0 && ` · ${free} free`}
          </p>
        )}
        <h1 className="mt-4 text-3xl font-medium sm:text-4xl">Previous year papers</h1>
        <p className="mt-2 text-lg leading-relaxed text-pretty text-muted-foreground">
          The real Kerala High Court Assistant papers, exactly as they were set. Attempt one against the clock, go
          through the answers, and see which topics come up every year.
        </p>
      </header>

      <div className="mt-10 grid grid-cols-[minmax(0,1fr)] gap-10 lg:grid-cols-[minmax(0,1fr)_18rem] xl:gap-14">
        <div className="min-w-0">
          {years.length === 0 ? (
            <div className="rounded-2xl border border-dashed p-10 text-center text-muted-foreground">
              Papers are being added. Check back soon.
            </div>
          ) : (
            <PaperYearList years={years} ownedBundles={ownedBundles} />
          )}
        </div>

        <aside className="space-y-6 lg:pt-1" aria-label="How to use these papers">
          <section className="rounded-2xl border bg-card p-5">
            <h2 className="text-base font-medium">How to use a past paper</h2>
            <ol className="mt-4 space-y-4">
              {STEPS.map((s, i) => (
                <li key={s.title} className="flex gap-3">
                  <span
                    className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary-soft text-xs font-medium text-primary tabular-nums"
                    aria-hidden="true"
                  >
                    {i + 1}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-medium">{s.title}</p>
                    <p className="mt-0.5 text-sm leading-relaxed text-muted-foreground">{s.body}</p>
                  </div>
                </li>
              ))}
            </ol>
            <Button asChild variant="soft" size="sm" className="mt-5 w-full">
              <Link href="/pyq/analysis">
                <BarChart3 /> Topic-wise analysis
              </Link>
            </Button>
          </section>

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
