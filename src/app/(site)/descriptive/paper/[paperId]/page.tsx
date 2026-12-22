import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronRight, Lock } from "lucide-react";
import { z } from "zod";
import { PaperStartForm } from "@/components/descriptive/paper-start-form";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getUser } from "@/lib/auth";
import { getPaperTest } from "@/lib/descriptive";
import { canSeePaperAnswers, getPyqPaper } from "@/lib/pyq";
import { finaliseExpiredAttempts } from "@/lib/tests";
import { fmtNum } from "@/lib/utils";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ paperId: string }> };

async function load(paperId: string) {
  if (!z.uuid().safeParse(paperId).success) return null;
  const paper = await getPyqPaper(paperId);
  return paper && paper.type === "descriptive" ? paper : null;
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const paper = await load((await params).paperId);
  if (!paper) return {};
  return { title: `${paper.year} descriptive paper, timed`, alternates: { canonical: `/descriptive/paper/${paper.id}` } };
}

const dateFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

export default async function DescriptivePaperIntro({ params }: Params) {
  const { paperId } = await params;
  const paper = await load(paperId);
  if (!paper) notFound();
  const user = await getUser();
  if (user) await finaliseExpiredAttempts(user.id);
  const [allowed, run] = await Promise.all([canSeePaperAnswers(paper, user?.id ?? null), getPaperTest(paper.id, user?.id ?? null)]);
  const totalMarks = paper.descriptive.reduce((a, q) => a + q.marks, 0);
  const totalWords = paper.descriptive.reduce((a, q) => a + (q.wordLimit ?? 0), 0);
  const available = paper.descriptive.length > 0 && run?.test.isPublished;

  return (
    <div className="container-page py-8 sm:py-10">
      <Breadcrumbs
        items={[
          { label: "Previous year papers", href: "/pyq" },
          { label: `${paper.year} paper`, href: `/pyq/${paper.id}` },
          { label: "Timed" },
        ]}
      />
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Badge variant="primary">Previous year paper · {paper.year}</Badge>
        {paper.access === "bundle" && <Badge variant="outline">Premium</Badge>}
      </div>
      <h1 className="mt-2 text-2xl font-medium tracking-tight sm:text-3xl">{paper.title}</h1>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="space-y-8">
          <dl className="grid grid-cols-3 gap-3">
            {[
              { k: "questions", v: paper.descriptive.length },
              { k: "minutes", v: paper.durationMinutes },
              { k: "marks", v: fmtNum(totalMarks) },
            ].map((x) => (
              <div key={x.k} className="rounded-2xl border bg-card p-4">
                <dd className="text-2xl font-semibold tabular-nums">{x.v}</dd>
                <dt className="text-sm text-muted-foreground">{x.k}</dt>
              </div>
            ))}
          </dl>

          <section aria-labelledby="qs-heading">
            <h2 id="qs-heading" className="mb-3 text-lg font-medium">
              In this paper
            </h2>
            <div className="overflow-hidden rounded-2xl border bg-card">
              <table className="w-full text-sm">
                <thead className="bg-muted/60 text-left text-muted-foreground">
                  <tr>
                    <th scope="col" className="px-4 py-2 font-medium">
                      Q
                    </th>
                    <th scope="col" className="px-4 py-2 font-medium">
                      Type
                    </th>
                    <th scope="col" className="px-4 py-2 text-right font-medium">
                      Words
                    </th>
                    <th scope="col" className="px-4 py-2 text-right font-medium">
                      Marks
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {paper.descriptive.map((q, i) => (
                    <tr key={q.id} className="border-t">
                      <td className="px-4 py-2.5 tabular-nums">{q.no ?? i + 1}</td>
                      <td className="px-4 py-2.5">{q.writingType.title}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{q.wordLimit ?? "–"}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{fmtNum(q.marks)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section aria-labelledby="how-heading">
            <h2 id="how-heading" className="mb-3 text-lg font-medium">
              Instructions
            </h2>
            <ul className="list-disc space-y-1.5 pl-5 text-[0.9375rem] leading-relaxed">
              <li>Answer every question in its own box. Move between questions freely from the question list.</li>
              <li>
                The timer starts when you begin and keeps running if you leave. When time runs out, your answers are submitted
                automatically.
              </li>
              <li>Your answers save as you type, and a copy is kept on this device if the connection drops.</li>
              {totalWords > 0 && <li>Keep close to each word limit: the counter turns amber just over the limit and red well over it.</li>}
              <li>After submitting, compare each answer with the model answer and score it against the marking points.</li>
            </ul>
          </section>
        </div>

        <aside className="lg:sticky lg:top-24 lg:self-start">
          <div className="rounded-2xl border bg-card p-4 sm:p-5">
            <p className="font-medium">{run?.open ? "Paper in progress" : "Ready when you are"}</p>
            <p className="mt-1 text-sm text-muted-foreground">
              {run?.open ? "Pick up where you left off. The clock has kept running." : `Set aside ${paper.durationMinutes} quiet minutes.`}
            </p>
            {!available ? (
              <p className="mt-4 text-sm text-muted-foreground">This paper isn&apos;t open for timed attempts yet.</p>
            ) : !user ? (
              <Button asChild size="lg" className="mt-5 w-full">
                <Link href={`/login?next=${encodeURIComponent(`/descriptive/paper/${paper.id}`)}`}>Sign in to start</Link>
              </Button>
            ) : !allowed ? (
              <div className="mt-4 space-y-3">
                <p className="flex items-center gap-2 text-sm">
                  <Lock className="size-4" aria-hidden="true" /> Part of {paper.bundle?.title ?? "a test bundle"}.
                </p>
                {paper.bundle && (
                  <Button asChild className="w-full">
                    <Link href={`/bundles/${paper.bundle.id}`}>Unlock for ₹{paper.bundle.priceInr}</Link>
                  </Button>
                )}
              </div>
            ) : (
              <PaperStartForm paperId={paper.id} resume={Boolean(run?.open)} />
            )}
          </div>

          {run && run.past.length > 0 && (
            <div className="mt-4 rounded-2xl border bg-card p-4 sm:p-5">
              <p className="font-medium">Your attempts</p>
              <ul className="mt-2 divide-y text-sm">
                {run.past.map((a) => (
                  <li key={a.id}>
                    <Link href={`/descriptive/results/${a.id}`} className="flex items-center gap-2 py-2.5 hover:text-primary">
                      <span className="flex-1">{a.submittedAt ? dateFmt.format(a.submittedAt) : ""}</span>
                      <span className="tabular-nums text-muted-foreground">
                        {a.score == null ? "not scored" : `${fmtNum(a.score)} / ${fmtNum(a.maxScore ?? totalMarks)}`}
                      </span>
                      <ChevronRight className="size-4 text-muted-foreground" aria-hidden="true" />
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
