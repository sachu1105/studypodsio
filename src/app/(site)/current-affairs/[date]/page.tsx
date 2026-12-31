import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, ChevronRight, Layers, LockKeyhole } from "lucide-react";
import { BookmarksProvider } from "@/components/ca/bookmarks";
import { EditionSection, editionHref } from "@/components/ca/edition";
import { UnlockProvider, UnlockTrigger } from "@/components/bundles/unlock-dialog";
import { UnlockCard } from "@/components/ca/unlock";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { JsonLd } from "@/components/seo/json-ld";
import { AiNote } from "@/components/legal/ai-note";
import { Button } from "@/components/ui/button";
import { CA_CATEGORIES, CA_CATEGORY_LABELS, formatCaDate, formatCaTime, isIsoDate, todayIST } from "@/lib/ca/constants";
import { FREE_STORIES, lockEdition } from "@/lib/ca/lock";
import { getEditionByDate } from "@/lib/ca/queries";
import { publicEnv } from "@/lib/env";
import { getOffers } from "@/lib/offers";
import { getLock } from "@/lib/paid";
import { defaultOgImage, siteConfig } from "@/lib/site";
import { clipText } from "@/lib/utils";

/*
 * One day's current affairs on its own page: /current-affairs/2026-12-24. Gives every edition an address that
 * can be shared and found ("current affairs 24 December 2026"). The feed at /current-affairs links here.
 */

// Per visitor: an admin can put it in a bundle at any time (getLock). The stories themselves come from the cache.
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ date: string }> };

const weekdayFmt = new Intl.DateTimeFormat("en-IN", { weekday: "long", timeZone: "UTC" });
const weekday = (date: string) => weekdayFmt.format(new Date(`${date}T00:00:00Z`));

async function load(date: string) {
  if (!isIsoDate(date) || date > todayIST()) return null;
  return getEditionByDate(date);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const edition = await load((await params).date);
  if (!edition) return { title: "No current affairs for this day" };
  const day = formatCaDate(edition.date);
  const title = `Current Affairs ${day}: ${siteConfig.examSeoName}`;
  const n = edition.items.length;
  // The headlines themselves say more to a searcher than a generic line.
  const description = clipText(
    `${n} current affairs ${n === 1 ? "story" : "stories"} from ${day} for the Kerala High Court Assistant exam: ${edition.items
      .map((i) => i.title)
      .join("; ")}.`,
    160,
  );
  const url = editionHref(edition.date);
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title: `${title} · ${siteConfig.name}`, description, type: "article", url, images: [defaultOgImage] },
  };
}

export default async function EditionPage({ params }: Props) {
  const [found, lock] = await Promise.all([load((await params).date), getLock("current_affairs")]);
  if (!found) notFound();
  const edition = lockEdition(found, lock, FREE_STORIES);
  const today = todayIST();
  const day = formatCaDate(edition.date);
  const count = edition.items.length;
  const topics = CA_CATEGORIES.filter((c) => edition.items.some((i) => i.category === c));

  return (
    <UnlockProvider offers={await getOffers(lock)}>
      <BookmarksProvider>
        <EditionJsonLd free={!lock} date={edition.date} publishedAt={edition.publishedAt} headlines={edition.items.map((i) => i.title)} />
        <div className="container-article py-8 sm:py-12">
          <div className="print:hidden">
            <Breadcrumbs items={[{ label: "Current affairs", href: "/current-affairs" }, { label: day }]} />
          </div>

          <header className="mt-4 max-w-3xl">
            <p className="text-sm font-medium text-primary">{weekday(edition.date)}&apos;s edition</p>
            <h1 className="mt-1 text-3xl font-medium sm:text-4xl">Current affairs, {day}</h1>
            <p className="mt-2 text-lg text-muted-foreground">
              {count} {count === 1 ? "story" : "stories"} for the Kerala High Court Assistant exam
              {topics.length > 1 && <> across {topics.length} topics</>}
              {edition.publishedAt && <>, published at {formatCaTime(edition.publishedAt)}</>}.
            </p>
            <AiNote about="news" className="mt-3" />
          </header>

          <div className="mt-4 flex flex-wrap gap-2 print:hidden">
            <Button asChild variant="outline">
              <UnlockTrigger bundleId={lock?.id} href="/current-affairs/revise" after="/current-affairs/revise">
                {lock ? <LockKeyhole /> : <Layers />} Quick revise
              </UnlockTrigger>
            </Button>
          </div>

          {topics.length > 1 && (
            <nav aria-label="Topics in this edition" className="mt-8 max-w-3xl print:hidden">
              <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
                {topics.map((c) => (
                  <li key={c}>
                    <a href={`#edition-${edition.date}-${c}`} className="font-medium text-primary hover:underline">
                      {CA_CATEGORY_LABELS[c]}{" "}
                      <span className="text-muted-foreground">({edition.items.filter((i) => i.category === c).length})</span>
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
          )}

          {lock && count > FREE_STORIES && (
            <UnlockCard lock={lock} className="mt-8 max-w-3xl">
              The first {FREE_STORIES} stories are free. Unlock all {count}, and every other day.
            </UnlockCard>
          )}

          <div className="mt-8 max-w-3xl">
            <EditionSection edition={edition} today={today} mode="grouped" standalone />
          </div>

          <nav aria-label="Other days" className="mt-12 flex max-w-3xl justify-between gap-4 border-t pt-6 text-sm print:hidden">
            {edition.previous ? (
              <Link href={editionHref(edition.previous)} className="inline-flex items-center gap-1 font-medium text-primary hover:underline">
                <ChevronLeft className="size-4" aria-hidden="true" /> {formatCaDate(edition.previous)}
              </Link>
            ) : (
              <span />
            )}
            {edition.next ? (
              <Link href={editionHref(edition.next)} className="inline-flex items-center gap-1 font-medium text-primary hover:underline">
                {formatCaDate(edition.next)} <ChevronRight className="size-4" aria-hidden="true" />
              </Link>
            ) : (
              <Link href="/current-affairs" className="inline-flex items-center gap-1 font-medium text-primary hover:underline">
                Latest current affairs <ChevronRight className="size-4" aria-hidden="true" />
              </Link>
            )}
          </nav>
        </div>
      </BookmarksProvider>
    </UnlockProvider>
  );
}

/** The day's edition as a dated collection of news, with its headlines in order. */
function EditionJsonLd({ free, date, publishedAt, headlines }: { free: boolean; date: string; publishedAt: string | null; headlines: string[] }) {
  const site = publicEnv.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  const url = `${site}${editionHref(date)}`;
  return (
    <JsonLd
      data={{
        "@context": "https://schema.org",
        "@type": "CollectionPage",
        name: `Current Affairs ${formatCaDate(date)}`,
        url,
        inLanguage: "en-IN",
        isAccessibleForFree: free,
        datePublished: publishedAt ?? date,
        about: `Current affairs for the ${siteConfig.examSeoName} exam`,
        isPartOf: { "@type": "WebSite", name: siteConfig.name, url: `${site}/` },
        mainEntity: {
          "@type": "ItemList",
          numberOfItems: headlines.length,
          itemListElement: headlines.map((name, i) => ({ "@type": "ListItem", position: i + 1, name })),
        },
      }}
    />
  );
}
