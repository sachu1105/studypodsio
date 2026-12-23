import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { Eye, PlayCircle } from "lucide-react";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { StaticVsCurrent, SubjectShareTable, TopTopics } from "@/components/pyq/analysis-parts";
import { HeatLegend } from "@/components/pyq/heatmap";
import { Button } from "@/components/ui/button";
import { heatClass } from "@/lib/heat";
import { getPyqAnalysis, getPyqPaper, resolvePaperParam } from "@/lib/pyq";
import { paperHref } from "@/lib/pyq-href";
import { cn, fmtNum } from "@/lib/utils";

type Props = { params: Promise<{ paperId: string }> };

/** paperId: the paper's slug (2022-objective); an id from an older link redirects to the slug. */
async function load(param: string) {
  const ref = await resolvePaperParam(param);
  if (!ref) return null;
  const paper = await getPyqPaper(ref.id);
  if (!paper || paper.type !== "objective") return null;
  return { paper, legacyId: ref.legacyId };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const paper = (await load((await params).paperId))?.paper;
  if (!paper) return {};
  return {
    title: `Kerala High Court Assistant ${paper.year} Question Paper Analysis: Topic-wise`,
    description: `Topic-wise analysis of the Kerala High Court Assistant ${paper.year} objective paper: which subjects and topics were asked, how many questions each, and how hard.`,
    alternates: { canonical: `${paperHref(paper)}/analysis` },
  };
}

export default async function PaperAnalysisPage({ params }: Props) {
  const found = await load((await params).paperId);
  if (!found) notFound();
  if (found.legacyId) permanentRedirect(`${paperHref(found.paper)}/analysis`);
  const { paper } = found;
  const analysis = await getPyqAnalysis(paper.examSlug, paper.id);
  const outdated = paper.questions.filter((q) => q.isOutdated).length;
  const diff = { easy: 0, medium: 0, hard: 0 };
  for (const q of paper.questions) if (q.difficulty) diff[q.difficulty]++;
  const rated = diff.easy + diff.medium + diff.hard;
  const year = paper.year;

  return (
    <div className="container-page py-8 sm:py-10">
      <Breadcrumbs
        items={[
          { label: "Previous year papers", href: "/pyq" },
          { label: `${year} objective`, href: paperHref(paper) },
          { label: "Analysis" },
        ]}
      />
      <h1 className="mt-4 text-2xl font-medium tracking-tight sm:text-3xl">{paper.title}: analysis</h1>
      <p className="mt-1.5 text-muted-foreground">
        {paper.questionCount} questions · {fmtNum(paper.totalMarks)} marks
        {outdated > 0 && ` · ${outdated} current-affairs question${outdated === 1 ? "" : "s"} may now be outdated`}
        {rated > 0 && ` · ${diff.easy} easy, ${diff.medium} medium, ${diff.hard} hard`}
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        {paper.testId && (
          <Button asChild size="sm">
            <Link href={`/tests/${paper.testId}`}>
              <PlayCircle /> Attempt this paper
            </Link>
          </Button>
        )}
        <Button asChild size="sm" variant="outline">
          <Link href={paperHref(paper)}>
            <Eye /> View questions
          </Link>
        </Button>
        <Button asChild size="sm" variant="ghost">
          <Link href="/pyq/analysis">All years</Link>
        </Button>
      </div>

      {!analysis || analysis.topics.length === 0 ? (
        <p className="mt-8 rounded-xl border border-dashed p-10 text-center text-muted-foreground">No questions to analyse yet.</p>
      ) : (
        <div className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-10 lg:grid-cols-2">
          <section aria-labelledby="topics">
            <h2 id="topics" className="mb-3 text-lg font-medium">Every topic in this paper</h2>
            <div className="overflow-x-auto rounded-xl border bg-card">
              <table className="w-full text-sm">
                <caption className="sr-only">Questions per topic in the {year} paper</caption>
                <thead className="text-left text-xs text-muted-foreground">
                  <tr>
                    <th scope="col" className="border-b px-3 py-2 font-medium">Topic</th>
                    <th scope="col" className="border-b px-3 py-2 text-right font-medium">Questions</th>
                    <th scope="col" className="border-b px-3 py-2 text-right font-medium">% of paper</th>
                  </tr>
                </thead>
                <tbody>
                  {analysis.topics.map((t) => (
                    <tr key={t.id}>
                      <th scope="row" className="border-b px-3 py-1.5 text-left font-normal">
                        {t.href ? (
                          <Link href={t.href} className="font-medium hover:text-primary hover:underline">{t.title}</Link>
                        ) : (
                          <span className="font-medium">{t.title}</span>
                        )}
                        <span className="block text-xs text-muted-foreground">
                          {analysis.subjects.find((s) => s.id === t.subjectId)?.name}
                        </span>
                      </th>
                      <td className="border-b px-3 py-1.5 text-right tabular-nums">{t.counts[year] ?? 0}</td>
                      <td className="border-b p-1 text-right">
                        <span className={cn("inline-flex h-8 min-w-14 items-center justify-end rounded-md px-2 tabular-nums", heatClass(t.pct[year] ?? 0))}>
                          {fmtNum(t.pct[year] ?? 0)}%
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <HeatLegend />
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
            <section aria-labelledby="top">
              <h2 id="top" className="mb-3 text-lg font-medium">Biggest topics</h2>
              <TopTopics analysis={analysis} limit={5} />
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
