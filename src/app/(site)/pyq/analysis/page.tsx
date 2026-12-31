import type { Metadata } from "next";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { StaticVsCurrent, SubjectShareTable, TopTopics } from "@/components/pyq/analysis-parts";
import { PyqHeatmap } from "@/components/pyq/heatmap";
import { getPyqAnalysis } from "@/lib/pyq";
import { defaultOgImage, siteConfig } from "@/lib/site";

const description =
  "Which topics are asked most in the Kerala High Court Assistant exam? Topic-wise share of every previous year paper, the 10 most-asked topics, and static GK vs current affairs.";

const title = `${siteConfig.examSeoName} Topic-wise Analysis: Most Asked Topics`;

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/pyq/analysis" },
  openGraph: { title: `${title} · ${siteConfig.name}`, description, images: [defaultOgImage] },
};

export default async function PyqAnalysisPage() {
  const analysis = await getPyqAnalysis(siteConfig.defaultExamSlug);
  const years = analysis?.years ?? [];
  return (
    <div className="container-page py-8 sm:py-10">
      <Breadcrumbs items={[{ label: "Previous year papers", href: "/pyq" }, { label: "Analysis" }]} />
      <h1 className="mt-4 text-2xl font-medium tracking-tight sm:text-3xl">Topic-wise PYQ analysis</h1>
      <p className="mt-1.5 max-w-2xl text-muted-foreground">
        {years.length
          ? `How much of each paper every topic took, across ${years.length} objective paper${years.length === 1 ? "" : "s"} (${years.map((y) => y.year).join(", ")}). Sorted by the average share.`
          : "The analysis appears once papers are added."}
      </p>

      {analysis && years.length > 0 && (
        <>
          <section aria-labelledby="heat" className="mt-8">
            <h2 id="heat" className="mb-3 text-lg font-medium">Topics × years</h2>
            <PyqHeatmap analysis={analysis} />
          </section>

          <div className="mt-10 grid grid-cols-[minmax(0,1fr)] gap-10 lg:grid-cols-2">
            <section aria-labelledby="top">
              <h2 id="top" className="mb-3 text-lg font-medium">10 most-asked topics</h2>
              <TopTopics analysis={analysis} />
            </section>
            <div className="space-y-10">
              <section aria-labelledby="sections">
                <h2 id="sections" className="mb-3 text-lg font-medium">By section</h2>
                <SubjectShareTable analysis={analysis} />
              </section>
              <section aria-labelledby="share">
                <h2 id="share" className="mb-3 text-lg font-medium">Static GK vs current affairs</h2>
                <StaticVsCurrent analysis={analysis} />
              </section>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
