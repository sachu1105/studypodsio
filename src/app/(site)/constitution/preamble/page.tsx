import type { Metadata } from "next";
import { ConstitutionFinder } from "@/components/constitution/finder";
import { SourceNote } from "@/components/constitution/source-note";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { PREAMBLE } from "@/lib/constitution/extras";

export const metadata: Metadata = {
  title: "Preamble of the Constitution of India",
  description: "The Preamble in full, the words the 42nd Amendment added, and the order of its four promises.",
  alternates: { canonical: "/constitution/preamble" },
};

export default function PreamblePage() {
  return (
    <div className="container-page py-6 sm:py-10">
      <div className="mx-auto max-w-3xl">
        <Breadcrumbs items={[{ label: "Constitution", href: "/constitution" }, { label: "Preamble" }]} />
        <div className="mt-4">
          <ConstitutionFinder compact />
        </div>
        <h1 className="mt-8 text-3xl font-semibold tracking-[-0.03em] sm:text-4xl">Preamble</h1>
        <div className="mt-6 space-y-5 rounded-3xl border bg-card p-6 text-lg leading-relaxed sm:p-10">
          <p>{PREAMBLE.intro}</p>
          {PREAMBLE.promises.map(([word, rest]) => (
            <p key={word}>
              <strong className="font-semibold text-primary">{word}</strong>, {rest}
            </p>
          ))}
          <p>
            and to promote among them all <strong className="font-semibold text-primary">{PREAMBLE.fraternity[0]}</strong> {PREAMBLE.fraternity[1]}
          </p>
          <p>{PREAMBLE.close}</p>
        </div>
        <h2 className="mt-10 text-2xl font-semibold tracking-[-0.02em]">Asked in exams</h2>
        <dl className="mt-4 divide-y rounded-2xl border bg-card px-5">
          {PREAMBLE.facts.map(([k, v]) => (
            <div key={k} className="grid gap-1 py-4 sm:grid-cols-[12rem_1fr] sm:gap-6">
              <dt className="font-medium">{k}</dt>
              <dd className="text-muted-foreground">{v}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-8">
          <SourceNote />
        </div>
      </div>
    </div>
  );
}
