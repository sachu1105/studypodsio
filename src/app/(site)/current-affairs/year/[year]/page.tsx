import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { PrintButton } from "@/components/ca/print-button";
import { YearDial } from "@/components/ca/year/year-dial";
import { YearStories } from "@/components/ca/year/year-stories";
import { AiNote } from "@/components/legal/ai-note";
import { JsonLd } from "@/components/seo/json-ld";
import { storyCount, yearHref } from "@/lib/ca/years";
import { getYearEditions } from "@/lib/ca/years/queries";
import { publicEnv } from "@/lib/env";
import { defaultOgImage, siteConfig } from "@/lib/site";

export const revalidate = 3600;
export const generateStaticParams = async () => [];

type Props = { params: Promise<{ year: string }> };

const find = async (year: string) =>
  (await getYearEditions()).find((e) => String(e.year) === year) ?? null;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const edition = await find((await params).year);
  if (!edition) return { title: "Year not found" };
  const title = `Current Affairs ${edition.year}, Year-End Edition: ${siteConfig.examSeoName}`;
  const description = `${storyCount(edition)} current affairs stories of ${edition.year} for the Kerala High Court Assistant exam, by month and topic, each with its source and a likely question.`;
  return {
    title,
    description,
    alternates: { canonical: yearHref(edition.year) },
    openGraph: {
      title: `${title} · ${siteConfig.name}`,
      description,
      type: "article",
      images: [defaultOgImage],
    },
  };
}

export default async function YearPage({ params }: Props) {
  const edition = await find((await params).year);
  if (!edition) notFound();
  const others = (await getYearEditions()).filter((e) => e.year !== edition.year);
  const site = publicEnv.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  const url = `${site}${yearHref(edition.year)}`;

  return (
    <div className="container-page py-6 sm:py-10">
      <JsonLd
        data={[
          {
            "@context": "https://schema.org",
            "@type": "Article",
            headline: `${edition.year} in current affairs`,
            url,
            datePublished: edition.published,
            dateModified: edition.updated,
            inLanguage: "en-IN",
            isAccessibleForFree: true,
            publisher: { "@type": "Organization", name: siteConfig.name, url: `${site}/` },
          },
          {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: siteConfig.name, item: `${site}/` },
              {
                "@type": "ListItem",
                position: 2,
                name: "Current affairs",
                item: `${site}/current-affairs`,
              },
              { "@type": "ListItem", position: 3, name: String(edition.year), item: url },
            ],
          },
        ]}
      />
      <Link
        href="/current-affairs"
        className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground print:hidden"
      >
        <ChevronLeft className="size-4" aria-hidden="true" /> Daily current affairs
      </Link>

      <p className="hidden text-3xl font-medium print:block">{edition.year} in current affairs</p>
      <YearDial edition={edition}>
        <h1 className="text-4xl leading-[1.05] font-medium sm:text-5xl xl:text-6xl">
          {edition.year} in current affairs
        </h1>
        <p className="mt-4 text-lg leading-relaxed text-pretty text-(--year-dim)">
          {edition.intro}
        </p>
      </YearDial>

      <YearStories topics={edition.topics}>
        {edition.mixUps.length > 0 && (
          <section aria-labelledby="mix-ups">
            <h2 id="mix-ups" className="text-3xl font-medium sm:text-4xl">
              Easy to mix up
            </h2>
            <div className="mt-6 grid gap-x-10 gap-y-8 sm:grid-cols-2">
              {edition.mixUps.map((m) => (
                <div key={m.title} className="break-inside-avoid">
                  <h3 className="font-medium">{m.title}</h3>
                  <dl className="mt-2 divide-y border-y">
                    {m.pairs.map(([name, meaning]) => (
                      <div key={name} className="py-2.5">
                        <dt className="font-semibold text-primary">{name}</dt>
                        <dd className="text-sm text-muted-foreground">{meaning}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              ))}
            </div>
          </section>
        )}
        <div className="border-t pt-6">
          <AiNote about="news" />
          <div className="mt-4">
            <PrintButton />
          </div>
          {others.length > 0 && (
            <nav
              aria-label="Other years"
              className="mt-6 flex flex-wrap gap-x-5 gap-y-2 print:hidden"
            >
              {others.map((e) => (
                <Link
                  key={e.year}
                  href={yearHref(e.year)}
                  className="font-medium text-primary hover:underline"
                >
                  {e.year} in current affairs
                </Link>
              ))}
            </nav>
          )}
        </div>
      </YearStories>
    </div>
  );
}
