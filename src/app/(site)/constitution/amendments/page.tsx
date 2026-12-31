import type { Metadata } from "next";
import { ArticleChips } from "@/components/constitution/article-chips";
import { ConstitutionFinder } from "@/components/constitution/finder";
import { SourceNote } from "@/components/constitution/source-note";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { getAmendments } from "@/lib/constitution";
import { ordinal } from "@/lib/constitution/href";

export const metadata: Metadata = {
  title: "Amendments of the Constitution of India",
  description: "Constitutional amendments, newest first: what the important ones did and which Articles each one changed.",
  alternates: { canonical: "/constitution/amendments" },
};

export default function AmendmentsPage() {
  const rows = getAmendments();
  return (
    <div className="container-page py-6 sm:py-10">
      <div className="mx-auto max-w-3xl">
        <Breadcrumbs items={[{ label: "Constitution", href: "/constitution" }, { label: "Amendments" }]} />
        <div className="mt-4">
          <ConstitutionFinder compact />
        </div>
        <h1 className="mt-8 text-3xl font-semibold tracking-[-0.03em] sm:text-4xl">Amendments</h1>
        <p className="mt-2 text-muted-foreground">
          Newest first, with the Articles each one changed. Amendments that changed only a Schedule may not be listed.
        </p>
        <ol className="mt-6 divide-y rounded-2xl border bg-card">
          {rows.map((m) => (
            <li key={m.n} id={`amendment-${m.n}`} className="scroll-mt-24 px-5 py-5 target:bg-primary-soft/50">
              <h2 className="font-semibold">
                {ordinal(m.n)} Amendment, <span className="tabular-nums">{m.year}</span>
              </h2>
              {m.gist && <p className="mt-1">{m.gist}</p>}
              {m.articles.length > 0 && (
                <div className="mt-3">
                  <ArticleChips ids={m.articles} />
                </div>
              )}
            </li>
          ))}
        </ol>
        <div className="mt-8">
          <SourceNote />
        </div>
      </div>
    </div>
  );
}
