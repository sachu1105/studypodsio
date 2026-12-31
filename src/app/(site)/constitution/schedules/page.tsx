import type { Metadata } from "next";
import { Lightbulb } from "lucide-react";
import { ArticleChips } from "@/components/constitution/article-chips";
import { ConstitutionFinder } from "@/components/constitution/finder";
import { NumberTile } from "@/components/constitution/number-tile";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { SCHEDULES } from "@/lib/constitution/extras";

export const metadata: Metadata = {
  title: "12 Schedules of the Constitution of India",
  description: "All twelve Schedules in simple words: what each holds, which Articles it belongs to and how to remember it.",
  alternates: { canonical: "/constitution/schedules" },
};

export default function SchedulesPage() {
  return (
    <div className="container-page py-6 sm:py-10">
      <div className="mx-auto max-w-3xl">
        <Breadcrumbs items={[{ label: "Constitution", href: "/constitution" }, { label: "Schedules" }]} />
        <div className="mt-4">
          <ConstitutionFinder compact />
        </div>
        <h1 className="mt-8 text-3xl font-semibold tracking-[-0.03em] sm:text-4xl">The 12 Schedules</h1>
        <p className="mt-2 text-muted-foreground">Lists and details kept at the end of the Constitution, each tied to certain Articles.</p>
        <ol className="mt-6 space-y-4">
          {SCHEDULES.map((x) => (
            <li key={x.n} id={`schedule-${x.n}`} className="flex scroll-mt-24 gap-4 rounded-2xl border bg-card p-5 transition-colors target:border-primary">
              <NumberTile>{String(x.n)}</NumberTile>
              <div className="min-w-0 flex-1">
                <p className="text-sm text-muted-foreground">{x.name}</p>
                <h2 className="text-lg font-semibold">{x.title}</h2>
                <p className="mt-1.5">{x.gist}</p>
                {x.trick && (
                  <p className="mt-3 flex gap-2.5 text-[0.9375rem] text-muted-foreground">
                    <Lightbulb className="mt-1 size-4 shrink-0 text-primary" aria-hidden="true" />
                    <span>{x.trick}</span>
                  </p>
                )}
                <div className="mt-4">
                  <ArticleChips ids={x.articles} />
                </div>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
