import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, ChevronDown } from "lucide-react";
import { ConstitutionFinder } from "@/components/constitution/finder";
import { MixUpCard } from "@/components/constitution/mix-up-card";
import { NumberDrill } from "@/components/constitution/number-drill";
import { SourceNote } from "@/components/constitution/source-note";
import { JsonLd } from "@/components/seo/json-ld";
import { getArticles, PARTS } from "@/lib/constitution";
import { articleHref } from "@/lib/constitution/href";
import { MIX_UPS } from "@/lib/constitution/memory";
import { publicEnv } from "@/lib/env";
import { defaultOgImage, siteConfig } from "@/lib/site";

export const revalidate = 3600;

const title = "Constitution of India: Search Any Article";
const description =
  "Search the Constitution of India by Article number or topic. Every Article in simple words, with its full text, amendments and an easy way to remember the number.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/constitution" },
  openGraph: { title: `${title} · ${siteConfig.name}`, description, images: [defaultOgImage] },
};

const PAIRS = [
  ["72", "161", "Pardon", "+ 89"],
  ["74", "163", "Council of Ministers", "+ 89"],
  ["76", "165", "Chief law officer", "+ 89"],
  ["110", "199", "Money Bill", "+ 89"],
  ["112", "202", "Budget", "+ 90"],
  ["123", "213", "Ordinance", "+ 90"],
];

const MORE = [
  { href: "/constitution/preamble", title: "Preamble", text: "The words, and the one time they changed" },
  { href: "/constitution/schedules", title: "12 Schedules", text: "What each one holds and how to remember it" },
  { href: "/constitution/amendments", title: "Amendments", text: "What changed, and which Articles" },
];

export default async function ConstitutionPage() {
  const articles = await getArticles();
  const parts = Object.entries(PARTS).map(([id, name]) => ({ id, name, articles: articles.filter((a) => a.part === id) }));
  const site = publicEnv.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");

  return (
    <div className="container-page py-8 sm:py-14">
      <JsonLd
        data={[
          {
            "@context": "https://schema.org",
            "@type": "CollectionPage",
            name: title,
            description,
            url: `${site}/constitution`,
            inLanguage: "en-IN",
            isAccessibleForFree: true,
          },
        ]}
      />
      <div className="mx-auto max-w-3xl text-center">
        <h1 className="text-3xl leading-tight font-semibold tracking-[-0.03em] text-balance sm:text-5xl">Find any Article of the Constitution</h1>
        <p className="mx-auto mt-3 max-w-xl text-pretty text-muted-foreground sm:text-lg">
          Type a number or what you remember of it. See what it says, what changed, and how to keep the number in mind.
        </p>
      </div>
      <div className="mx-auto mt-7 max-w-3xl sm:mt-9">
        <ConstitutionFinder />
      </div>

      <section aria-labelledby="drill" className="mx-auto mt-14 max-w-5xl sm:mt-20">
        <h2 id="drill" className="text-2xl font-semibold tracking-[-0.02em] sm:text-3xl">Test your numbers</h2>
        <div className="mt-5">
          <NumberDrill />
        </div>
      </section>

      <section aria-labelledby="twins" className="mx-auto mt-14 max-w-5xl sm:mt-20">
        <h2 id="twins" className="text-2xl font-semibold tracking-[-0.02em] sm:text-3xl">Learn one number, get two</h2>
        <p className="mt-2 max-w-2xl text-muted-foreground">
          Many rules appear twice: once for the Union, once for the States. Add 89 to the Union Article, or 90 for money matters and Ordinances.
        </p>
        <ul className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {PAIRS.map(([u, s, label, add]) => (
            <li key={u} className="rounded-2xl border bg-card p-4">
              <p className="text-sm text-muted-foreground">{label}</p>
              <p className="mt-1.5 flex items-center gap-3 font-display text-2xl font-semibold tabular-nums">
                <Link href={articleHref(u)} className="hover:text-primary">
                  <span className="sr-only">Article </span>{u}
                </Link>
                <span className="rounded-full bg-primary-soft px-2.5 py-0.5 font-sans text-sm text-primary-soft-foreground">{add}</span>
                <Link href={articleHref(s)} className="hover:text-primary">
                  <span className="sr-only">Article </span>{s}
                </Link>
              </p>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="mix-ups" className="mx-auto mt-14 max-w-5xl sm:mt-20">
        <h2 id="mix-ups" className="text-2xl font-semibold tracking-[-0.02em] sm:text-3xl">Easy to mix up</h2>
        <ul className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2">
          {MIX_UPS.map((m) => (
            <li key={m.title}>
              <MixUpCard mix={m} />
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="browse" className="mx-auto mt-14 max-w-5xl sm:mt-20">
        <h2 id="browse" className="text-2xl font-semibold tracking-[-0.02em] sm:text-3xl">Browse by Part</h2>
        <ul className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-3">
          {MORE.map((m) => (
            <li key={m.href}>
              <Link href={m.href} className="group flex h-full items-center justify-between gap-3 rounded-2xl border bg-card p-4 transition-colors hover:border-primary/40">
                <span>
                  <span className="block font-semibold">{m.title}</span>
                  <span className="mt-0.5 block text-sm text-muted-foreground">{m.text}</span>
                </span>
                <ArrowRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
        <div className="mt-4 divide-y rounded-2xl border bg-card">
          {parts.map((p) => (
            <details key={p.id} id={`part-${p.id.toLowerCase()}`} className="group">
              <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 py-3 sm:px-5 [&::-webkit-details-marker]:hidden">
                <span className="w-16 shrink-0 text-sm font-semibold text-primary">Part {p.id}</span>
                <span className="min-w-0 flex-1 font-medium">{p.name}</span>
                <span className="hidden shrink-0 text-sm text-muted-foreground tabular-nums sm:block">
                  {p.articles.length === 1 ? p.articles[0].id : `${p.articles[0].id} to ${p.articles.at(-1)!.id}`}
                </span>
                <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden="true" />
              </summary>
              <ul className="grid gap-x-6 px-2 pb-3 sm:grid-cols-2 sm:px-3">
                {p.articles.map((a) => (
                  <li key={a.id}>
                    <Link href={articleHref(a.id)} prefetch={false} className="flex min-h-11 items-baseline gap-3 rounded-lg px-2 py-2 hover:bg-subtle">
                      <span className="w-14 shrink-0 font-semibold tabular-nums">{a.id}</span>
                      <span className="min-w-0 text-[0.9375rem] text-muted-foreground">
                        {a.title}
                        {a.omitted && " (no longer in force)"}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </details>
          ))}
        </div>
        <div className="mt-6">
          <SourceNote />
        </div>
      </section>
    </div>
  );
}
