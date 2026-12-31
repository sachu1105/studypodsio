import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, ChevronRight, Layers } from "lucide-react";
import { BookmarksProvider } from "@/components/ca/bookmarks";
import { CaItemEntry } from "@/components/ca/ca-item";
import { PrintButton } from "@/components/ca/print-button";
import { AiNote } from "@/components/legal/ai-note";
import { Button } from "@/components/ui/button";
import { CA_CATEGORIES, CA_CATEGORY_LABELS, formatWeekRange, isIsoDate } from "@/lib/ca/constants";
import { getDigestBySlug } from "@/lib/ca/queries";
import { defaultOgImage, siteConfig } from "@/lib/site";

export const revalidate = 3600;
export const generateStaticParams = async () => [];

type Props = { params: Promise<{ slug: string }> };

async function load(slug: string) {
  if (!isIsoDate(slug)) return null;
  return getDigestBySlug(slug);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const digest = await load((await params).slug);
  if (!digest) return { title: "Weekly digest not found" };
  const range = formatWeekRange(digest.weekStart, digest.weekEnd);
  const title = `Current Affairs ${range}: ${siteConfig.examSeoName}`;
  const description = `${digest.items.length} current affairs stories from ${range} for the Kerala High Court Assistant exam, grouped by topic.`;
  return {
    title,
    description,
    alternates: { canonical: `/current-affairs/week/${digest.slug}` },
    openGraph: { title: `${title} · ${siteConfig.name}`, description, type: "article", images: [defaultOgImage] },
  };
}

export default async function WeeklyDigestPage({ params }: Props) {
  const digest = await load((await params).slug);
  if (!digest) notFound();
  const range = formatWeekRange(digest.weekStart, digest.weekEnd);
  const groups = CA_CATEGORIES.map((c) => ({ category: c, items: digest.items.filter((i) => i.category === c) })).filter(
    (g) => g.items.length > 0,
  );

  return (
    <BookmarksProvider>
      <div className="container-article py-8 sm:py-12">
        <Link
          href="/current-affairs"
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground print:hidden"
        >
          <ChevronLeft className="size-4" aria-hidden="true" /> Current affairs
        </Link>

        <header className="mt-3 max-w-3xl">
          <p className="text-sm font-medium text-primary">Weekly digest</p>
          <h1 className="mt-1 text-3xl font-medium sm:text-4xl">{range}</h1>
          <p className="mt-2 text-lg text-muted-foreground">
            {digest.items.length} {digest.items.length === 1 ? "story" : "stories"} across {groups.length}{" "}
            {groups.length === 1 ? "topic" : "topics"}. Read it through once, then revise.
          </p>
          <AiNote about="news" className="mt-3" />
        </header>

        <div className="mt-4 flex flex-wrap gap-2 print:hidden">
          <PrintButton />
          <Button asChild variant="ghost">
            <Link href="/current-affairs/revise">
              <Layers /> Quick revise
            </Link>
          </Button>
        </div>

        {groups.length > 0 && (
          <nav aria-label="Topics this week" className="mt-8 max-w-3xl print:hidden">
            <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
              {groups.map((g) => (
                <li key={g.category}>
                  <a href={`#${g.category}`} className="font-medium text-primary hover:underline">
                    {CA_CATEGORY_LABELS[g.category]} <span className="text-muted-foreground">({g.items.length})</span>
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        )}

        <div className="mt-8 max-w-3xl space-y-10">
          {groups.map((g) => (
            <section key={g.category} id={g.category} aria-labelledby={`${g.category}-h`} className="scroll-mt-24 break-inside-avoid-page">
              <h2 id={`${g.category}-h`} className="border-b pb-2 text-2xl font-medium">
                {CA_CATEGORY_LABELS[g.category]}
              </h2>
              <div className="divide-y">
                {g.items.map((item) => (
                  <CaItemEntry key={item.id} item={item} showCategory={false} />
                ))}
              </div>
            </section>
          ))}
        </div>

        <nav aria-label="Other weeks" className="mt-12 flex max-w-3xl justify-between gap-4 border-t pt-6 text-sm print:hidden">
          {digest.previous ? (
            <Link href={`/current-affairs/week/${digest.previous}`} className="inline-flex items-center gap-1 font-medium text-primary hover:underline">
              <ChevronLeft className="size-4" aria-hidden="true" /> Previous week
            </Link>
          ) : (
            <span />
          )}
          {digest.next && (
            <Link href={`/current-affairs/week/${digest.next}`} className="inline-flex items-center gap-1 font-medium text-primary hover:underline">
              Next week <ChevronRight className="size-4" aria-hidden="true" />
            </Link>
          )}
        </nav>
      </div>
    </BookmarksProvider>
  );
}
