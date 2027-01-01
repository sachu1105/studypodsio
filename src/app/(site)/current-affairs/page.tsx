import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Bookmark, CalendarDays, Layers, LockKeyhole, Newspaper, Search } from "lucide-react";
import { z } from "zod";
import { BookmarksProvider } from "@/components/ca/bookmarks";
import { UnlockProvider, UnlockTrigger } from "@/components/bundles/unlock-dialog";
import { CategoryChips } from "@/components/ca/category-chips";
import { JsonLd } from "@/components/seo/json-ld";
import { EditionSection, EditionStatusCard, editionHref } from "@/components/ca/edition";
import { WeekCard } from "@/components/ca/week/week-card";
import { UnlockCard } from "@/components/ca/unlock";
import { YearBanner } from "@/components/ca/year/year-banner";
import { AiNote } from "@/components/legal/ai-note";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  CA_CATEGORIES,
  CA_CATEGORY_LABELS,
  CA_EDITION_TIME_LABEL,
  editionStatus,
  formatCaWeekday,
  formatWeekRange,
  isIsoDate,
  todayIST,
} from "@/lib/ca/constants";
import { getCaCategoriesWithNews, getCaFeed, getPublishedDigests, getRecentEditions } from "@/lib/ca/queries";
import { FREE_STORIES, lockEdition } from "@/lib/ca/lock";
import { getYearEditions } from "@/lib/ca/years/queries";
import { publicEnv } from "@/lib/env";
import { getOffers } from "@/lib/offers";
import { getLock } from "@/lib/paid";
import { defaultOgImage, siteConfig } from "@/lib/site";

const paramsSchema = z.object({
  category: z.enum(CA_CATEGORIES).optional().catch(undefined),
  q: z.string().trim().max(100).optional().catch(undefined),
  before: z.string().refine(isIsoDate).optional().catch(undefined),
});

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const p = paramsSchema.parse(await searchParams);
  // Names the exam: "Current affairs" alone matches nothing anyone searches for.
  const title = p.category
    ? `${CA_CATEGORY_LABELS[p.category]} Current Affairs for ${siteConfig.examSeoName}`
    : `Daily Current Affairs for ${siteConfig.examSeoName}`;
  // "Kerala" stays a proper noun; other labels read as plain words mid-sentence.
  const label = p.category ? (p.category === "kerala" ? "Kerala" : CA_CATEGORY_LABELS[p.category].toLowerCase()) : null;
  const description = `Daily ${label ? label + " " : ""}current affairs for the Kerala High Court Assistant exam: a new edition every weekday at 12 noon, each story in a few lines with its source, and a weekly digest.`;
  return {
    title,
    description,
    alternates: { canonical: p.category ? `/current-affairs?category=${p.category}` : "/current-affairs" },
    robots: p.q || p.before ? { index: false, follow: true } : undefined,
    openGraph: { title: `${title} · ${siteConfig.name}`, description, images: [defaultOgImage] },
  };
}

export default async function CurrentAffairsPage({ searchParams }: Props) {
  const p = paramsSchema.parse(await searchParams);
  const [feed, digests, editions, categories, years, lock] = await Promise.all([
    getCaFeed(p),
    getPublishedDigests(4),
    getRecentEditions(6),
    getCaCategoriesWithNews(),
    getYearEditions(),
    getLock("current_affairs"),
  ]);
  const showYear = !p.category && !p.q && !p.before && years.length > 0;
  const yearLock = showYear ? await getLock("ca_year", String(years[0].year)) : null;
  const offers = await getOffers(lock, yearLock);
  const today = todayIST();
  const latest = editions[0] ?? null;
  const status = editionStatus(latest?.date ?? null);

  const href = (over: Partial<Record<"category" | "q" | "before", string | undefined>>) => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries({ category: p.category, q: p.q, ...over })) if (v) params.set(k, v);
    const qs = params.toString();
    return qs ? `/current-affairs?${qs}` : "/current-affairs";
  };
  const reviseHref = p.category ? `/current-affairs/revise?category=${p.category}` : "/current-affairs/revise";
  const filtered = Boolean(p.category || p.q);
  const days = feed.days.map((d) => lockEdition(d, lock, filtered ? 0 : FREE_STORIES));
  const mode = p.category ? "flat" : p.q ? "search" : "grouped";

  return (
    <UnlockProvider offers={offers}>
      <BookmarksProvider>
        {!filtered && !p.before && <CurrentAffairsJsonLd updated={latest?.publishedAt ?? null} free={!lock} />}
        <div className="container-page py-8 sm:py-12">
          <header className="flex flex-col gap-5 xl:flex-row xl:items-end xl:justify-between xl:gap-10">
            <div>
              <h1 className="text-3xl font-medium sm:text-4xl">Current affairs</h1>
              <p className="mt-2 text-lg leading-relaxed text-pretty text-muted-foreground">
                News for the Kerala High Court Assistant exam, every weekday at {CA_EDITION_TIME_LABEL}. Each story in a few lines.
              </p>
              <AiNote about="news" className="mt-2" />
            </div>
            <div className="flex shrink-0 flex-wrap gap-2">
              <Button asChild variant="soft" size="sm">
                <UnlockTrigger bundleId={lock?.id} href={reviseHref} after={reviseHref}>
                  {lock ? <LockKeyhole /> : <Layers />} Quick revise
                </UnlockTrigger>
              </Button>
              {/* On a wide screen the digest has its own card beside the stories. */}
              {digests[0] && (
                <Button asChild variant="soft" size="sm" className="xl:hidden">
                  <Link href={`/current-affairs/week/${digests[0].slug}`}>
                    <CalendarDays /> Weekly digest
                  </Link>
                </Button>
              )}
              <Button asChild variant="ghost" size="sm" className="xl:order-first">
                <Link href="/current-affairs/bookmarks">
                  <Bookmark /> My bookmarks
                </Link>
              </Button>
            </div>
          </header>

          {showYear && <YearBanner edition={years[0]} lock={yearLock} />}

          {/* One column on a phone; topics beside the stories from lg; digest and past editions on the right from xl. */}
          <div className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-y-3 lg:grid-cols-[10.5rem_minmax(0,1fr)] lg:grid-rows-[auto_1fr] lg:gap-x-10 lg:gap-y-8 xl:grid-cols-[10.5rem_minmax(0,1fr)_18rem] xl:gap-x-12">
            <form method="get" action="/current-affairs" role="search" className="flex gap-2 lg:col-start-2">
              {p.category && <input type="hidden" name="category" value={p.category} />}
              <label htmlFor="ca-search" className="sr-only">
                Search current affairs
              </label>
              <div className="relative min-w-0 flex-1">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <Input
                  id="ca-search"
                  name="q"
                  type="search"
                  defaultValue={p.q}
                  placeholder="Search, e.g. ISRO or Kerala budget"
                  className="pl-9"
                />
              </div>
              <Button type="submit" variant="outline">
                Search
              </Button>
            </form>
            <CategoryChips
              rail
              active={p.category}
              available={categories}
              href={(c) => href({ category: c, before: undefined })}
              className="lg:sticky lg:top-24 lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:self-start"
            />

            <div className="mt-5 min-w-0 lg:col-start-2 lg:mt-0">
              {/* Once today's edition is out, its own heading says so. */}
              {status.kind !== "out" && !filtered && !p.before && (
                <EditionStatusCard status={status} latest={latest} today={today} reviseHref={reviseHref} lockedBy={lock?.id} className="mb-8" />
              )}
              {lock && (
                <UnlockCard lock={lock} className="mb-8">
                  Every headline is free, and so are the first {FREE_STORIES} stories of each day. Unlock the rest, the weekly
                  digests and Quick revise.
                </UnlockCard>
              )}
              {(p.q || p.before) && (
                <p className="mb-8 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground" role="status">
                  {p.q && (
                    <span>
                      Results for &ldquo;{p.q}&rdquo;{p.category ? ` in ${CA_CATEGORY_LABELS[p.category]}` : ""}.
                    </span>
                  )}
                  <Link href={href({ q: undefined, before: undefined })} className="inline-flex items-center gap-1 font-medium text-primary hover:underline">
                    <ArrowLeft className="size-3.5" aria-hidden="true" />
                    {p.q ? "Clear search" : "Back to the latest edition"}
                  </Link>
                </p>
              )}

              {days.length === 0 ? (
                <div className="rounded-2xl border border-dashed p-10 text-center">
                  <Newspaper className="mx-auto size-8 text-muted-foreground" aria-hidden="true" />
                  <p className="mt-3 font-medium">{filtered ? "Nothing matches yet" : "No current affairs yet"}</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {filtered ? (
                      <Link href="/current-affairs" className="font-medium text-primary hover:underline">
                        See all current affairs
                      </Link>
                    ) : (
                      `A new edition goes up every weekday at ${CA_EDITION_TIME_LABEL}.`
                    )}
                  </p>
                </div>
              ) : (
                <div className="space-y-14">
                  {days.map((day) => (
                    <EditionSection key={day.date} edition={day} today={today} mode={mode} />
                  ))}
                </div>
              )}

              {feed.nextBefore && (
                <div className="mt-12 border-t pt-6">
                  <Button asChild variant="outline">
                    <Link href={href({ before: feed.nextBefore })}>Older editions</Link>
                  </Button>
                </div>
              )}
            </div>

            <aside className="mt-14 grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:col-start-2 xl:col-start-3 xl:row-span-2 xl:row-start-1 xl:mt-0 xl:block xl:space-y-8" aria-label="About current affairs">
              <section aria-labelledby="digests-heading">
                <h2 id="digests-heading" className="font-medium">
                  Weekly digests
                </h2>
                {digests.length === 0 ? (
                  <p className="mt-1 text-sm text-muted-foreground">The first digest appears next Monday.</p>
                ) : (
                  <div className="mt-3">
                    <WeekCard digest={digests[0]} />
                  </div>
                )}
                {digests.length > 1 && (
                  <ul className="mt-3 divide-y">
                    {digests.slice(1).map((d) => (
                      <li key={d.slug}>
                        <Link href={`/current-affairs/week/${d.slug}`} className="group flex items-center justify-between gap-3 py-2.5 text-sm">
                          <span className="font-medium group-hover:text-primary">{formatWeekRange(d.weekStart, d.weekEnd)}</span>
                          <span className="shrink-0 text-muted-foreground tabular-nums">{d.itemCount} stories</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              {editions.length > 0 && (
                <section aria-labelledby="editions-heading">
                  <h2 id="editions-heading" className="font-medium">
                    Recent editions
                  </h2>
                  <ul className="mt-3 divide-y border-y">
                    {editions.map((e) => (
                      <li key={e.date}>
                        <Link
                          href={editionHref(e.date)}
                          className="group flex items-center justify-between gap-3 py-2.5 text-sm"
                        >
                          <span className="font-medium group-hover:text-primary">{formatCaWeekday(e.date)}</span>
                          <span className="shrink-0 text-muted-foreground tabular-nums">
                            {e.count} {e.count === 1 ? "story" : "stories"}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              <section aria-labelledby="schedule-heading">
                <h2 id="schedule-heading" className="font-medium">
                  The week
                </h2>
                <dl className="mt-3 space-y-3 text-sm">
                  <div>
                    <dt className="font-medium">Monday to Friday, {CA_EDITION_TIME_LABEL}</dt>
                    <dd className="text-muted-foreground">
                      A new edition. Next: {status.next === today ? "today" : formatCaWeekday(status.next)}.
                    </dd>
                  </div>
                  <div>
                    <dt className="font-medium">Sunday</dt>
                    <dd className="text-muted-foreground">Quick revise the last 7 days.</dd>
                  </div>
                  <div>
                    <dt className="font-medium">Monday</dt>
                    <dd className="text-muted-foreground">Last week&apos;s digest, on one page.</dd>
                  </div>
                </dl>
              </section>
            </aside>
          </div>
        </div>
      </BookmarksProvider>
    </UnlockProvider>
  );
}

/** The feed as a regularly updated collection page, with its place in the site. */
function CurrentAffairsJsonLd({ updated, free }: { updated: string | null; free: boolean }) {
  const site = publicEnv.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  const url = `${site}/current-affairs`;
  return (
    <JsonLd
      data={[
        {
          "@context": "https://schema.org",
          "@type": "CollectionPage",
          name: `Daily Current Affairs for ${siteConfig.examSeoName}`,
          description: `Exam-relevant news for the ${siteConfig.examSeoName} exam: a new edition every weekday, each story in a few lines with its source.`,
          url,
          inLanguage: "en-IN",
          isAccessibleForFree: free,
          ...(updated ? { dateModified: updated } : {}),
          isPartOf: { "@type": "WebSite", name: siteConfig.name, url: `${site}/` },
        },
        {
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: siteConfig.name, item: `${site}/` },
            { "@type": "ListItem", position: 2, name: "Current affairs", item: url },
          ],
        },
      ]}
    />
  );
}
