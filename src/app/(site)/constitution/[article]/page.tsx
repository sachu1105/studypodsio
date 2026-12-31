import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { ArrowLeft, ArrowRight, ArrowRightLeft, Info, Lightbulb } from "lucide-react";
import { ArticleText } from "@/components/constitution/article-text";
import { ChangeList, formatDay } from "@/components/constitution/change-list";
import { ConstitutionFinder } from "@/components/constitution/finder";
import { MixUpCard } from "@/components/constitution/mix-up-card";
import { NumberTile } from "@/components/constitution/number-tile";
import { SourceNote } from "@/components/constitution/source-note";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { JsonLd } from "@/components/seo/json-ld";
import { changeName, changesAfterText, getArticles, PARTS, TEXT_AS_OF } from "@/lib/constitution";
import { articleFromSlug, articleHref } from "@/lib/constitution/href";
import { mixUpsFor, twinOf } from "@/lib/constitution/memory";
import { publicEnv } from "@/lib/env";
import { defaultOgImage, siteConfig } from "@/lib/site";

export const revalidate = 3600;
/** The ones people look up most are ready from the start; the rest are made on the first visit. */
export const generateStaticParams = async () =>
  (await getArticles()).filter((a) => a.fav).map((a) => ({ article: `article-${a.id.toLowerCase()}` }));

type Props = { params: Promise<{ article: string }> };

async function find(slug: string) {
  const id = articleFromSlug(slug);
  const all = await getArticles();
  const at = all.findIndex((a) => a.id === id);
  if (at < 0) return null;
  return { article: all[at], previous: all[at - 1], next: all[at + 1], all };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const found = await find((await params).article);
  if (!found) return { title: "Article not found" };
  const { article: a } = found;
  const title = `Article ${a.id} of the Constitution: ${a.title}`;
  const description = `${a.gist} Full text, amendments and how to remember the number.`;
  return {
    title,
    description,
    alternates: { canonical: articleHref(a.id) },
    openGraph: { title: `${title} · ${siteConfig.name}`, description, type: "article", images: [defaultOgImage] },
  };
}

export default async function ArticlePage({ params }: Props) {
  const slug = (await params).article;
  const found = await find(slug);
  if (!found) notFound();
  const { article: a, previous, next, all } = found;
  // "/constitution/21A" is easy to guess, but each Article has one address.
  if (articleHref(a.id) !== `/constitution/${slug}`) permanentRedirect(articleHref(a.id));
  const twin = twinOf(a.id);
  const twinTitle = twin && all.find((x) => x.id === twin.id)?.title;
  const mixUps = mixUpsFor(a.id);
  const later = a.textUpdated ? [] : changesAfterText(a);
  const place = [`Part ${a.part}: ${PARTS[a.part as keyof typeof PARTS]}`, a.chapter, a.group].filter(Boolean);
  // The mix-up card already carries its own trick.
  const tip = a.tip && !mixUps.some((m) => m.trick === a.tip) ? a.tip : null;
  const site = publicEnv.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");

  return (
    <div className="container-page py-6 sm:py-10">
      <JsonLd
        data={[
          {
            "@context": "https://schema.org",
            "@type": "Article",
            headline: `Article ${a.id}: ${a.title}`.slice(0, 110),
            description: a.gist,
            url: `${site}${articleHref(a.id)}`,
            inLanguage: "en-IN",
            isAccessibleForFree: true,
            publisher: { "@type": "Organization", name: siteConfig.name, url: `${site}/` },
          },
        ]}
      />
      <div className="mx-auto max-w-3xl">
        <Breadcrumbs items={[{ label: "Constitution", href: "/constitution" }, { label: `Article ${a.id}` }]} />
        <div className="mt-4">
          <ConstitutionFinder compact />
        </div>

        <header className="mt-8 flex items-start gap-4 sm:gap-6">
          <NumberTile size="lg" muted={a.omitted}>{a.id}</NumberTile>
          <div className="min-w-0 flex-1">
            <p className="text-sm text-muted-foreground">{place.join(" · ")}</p>
            <h1 className="mt-1 text-2xl leading-tight font-semibold tracking-[-0.02em] text-balance sm:text-4xl">
              <span className="sr-only">Article {a.id}: </span>
              {a.title}
            </h1>
          </div>
        </header>

        <section aria-labelledby="gist" className="mt-6">
          <h2 id="gist" className="sr-only">In simple words</h2>
          <p className="text-lg leading-relaxed text-pretty sm:text-xl">{a.gist}</p>
          {a.note && (
            <p className="mt-4 flex gap-3 text-[0.9375rem] text-muted-foreground">
              <Info className="mt-1 size-4 shrink-0 text-primary" aria-hidden="true" />
              <span>{a.note}</span>
            </p>
          )}
        </section>

        {(tip || twin) && (
          <section aria-label="Remember the number" className="mt-6 divide-y rounded-2xl bg-primary-soft px-5 text-primary-soft-foreground">
            {tip && (
              <p className="flex gap-3 py-4">
                <Lightbulb className="mt-1 size-4 shrink-0" aria-hidden="true" />
                <span>{tip}</span>
              </p>
            )}
            {twin && (
              <p className="flex gap-3 py-4">
                <ArrowRightLeft className="mt-1 size-4 shrink-0" aria-hidden="true" />
                <span>
                  {twin.label}:{" "}
                  <Link href={articleHref(twin.id)} className="font-semibold underline underline-offset-4">
                    Article {twin.id}, {twinTitle}
                  </Link>
                  . <span className="whitespace-nowrap tabular-nums">{twin.hint}</span>
                </span>
              </p>
            )}
          </section>
        )}

        <section aria-labelledby="text" className="mt-10">
          <h2 id="text" className="text-2xl font-semibold tracking-[-0.02em]">{a.omitted ? "No longer in force" : "Full text"}</h2>
          {later.length > 0 && (
            <div className="mt-4 rounded-2xl bg-warning-soft p-4 text-warning-soft-foreground">
              <p className="font-semibold">
                Changed after this text was printed: {[...new Set(later.map(changeName))].join(", ")}
              </p>
              <p className="mt-1 text-[0.9375rem]">
                The wording below is as on {formatDay(TEXT_AS_OF)}. See what changed under Amendments.
              </p>
            </div>
          )}
          <div className="mt-4">
            {a.body.length > 0 ? (
              <ArticleText body={a.body} />
            ) : (
              <p className="text-muted-foreground">This Article was removed from the Constitution, so there is no text in force to show.</p>
            )}
          </div>
        </section>

        <section aria-labelledby="changes" className="mt-10">
          <h2 id="changes" className="text-2xl font-semibold tracking-[-0.02em]">Amendments</h2>
          <div className="mt-4">
            {a.am.length ? (
              <ChangeList changes={a.am} />
            ) : (
              <p className="text-muted-foreground">No amendments are noted against this Article in the official edition.</p>
            )}
          </div>
        </section>

        {mixUps.length > 0 && (
          <section aria-labelledby="mix-ups" className="mt-10">
            <h2 id="mix-ups" className="text-2xl font-semibold tracking-[-0.02em]">Easy to mix up</h2>
            <div className="mt-4 space-y-4">
              {mixUps.map((m) => (
                <MixUpCard key={m.title} mix={m} current={a.id} />
              ))}
            </div>
          </section>
        )}

        <nav aria-label="Next and previous Articles" className="mt-10 grid grid-cols-2 gap-3">
          {previous ? <Neighbour a={previous} back /> : <span />}
          {next && <Neighbour a={next} />}
        </nav>
        <div className="mt-8">
          <SourceNote />
        </div>
      </div>
    </div>
  );
}

function Neighbour({ a, back }: { a: { id: string; title: string }; back?: boolean }) {
  return (
    <Link
      href={articleHref(a.id)}
      rel={back ? "prev" : "next"}
      className={`rounded-2xl border bg-card p-4 transition-colors hover:border-primary/40 ${back ? "" : "text-right"}`}
    >
      <span className={`flex items-center gap-1.5 font-semibold ${back ? "" : "justify-end"}`}>
        {back && <ArrowLeft className="size-4" aria-hidden="true" />}
        Article {a.id}
        {!back && <ArrowRight className="size-4" aria-hidden="true" />}
      </span>
      <span className="mt-1 line-clamp-2 text-sm text-muted-foreground">{a.title}</span>
    </Link>
  );
}
