import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { BookmarksProvider } from "@/components/ca/bookmarks";
import { CaItemBody } from "@/components/ca/ca-item";
import { PrintButton } from "@/components/ca/print-button";
import { AiNote } from "@/components/legal/ai-note";
import { WeekDigest } from "@/components/ca/week/week-digest";
import { addDays, CA_CATEGORIES, formatWeekRange, isIsoDate } from "@/lib/ca/constants";
import { getDigestBySlug } from "@/lib/ca/queries";
import { staticGk } from "@/lib/ca/static-gk";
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
  // Kerala first: the exam asks it most.
  const topics = (["kerala", ...CA_CATEGORIES.filter((c) => c !== "kerala")] as const).filter((c) =>
    digest.items.some((i) => i.category === c),
  );
  // Kerala first within a day too, so its blocks sit together.
  const items = [...digest.items].sort((a, b) => topics.indexOf(a.category) - topics.indexOf(b.category));
  const stories = items.map((item) => ({
    id: item.id,
    title: item.title,
    category: item.category,
    date: item.eventDate,
    gk: staticGk(item.summaryMd),
    body: <CaItemBody item={item} showDate />,
  }));

  return (
    <BookmarksProvider>
      <div className="container-page py-8 sm:py-12">
        <Link
          href="/current-affairs"
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground print:hidden"
        >
          <ChevronLeft className="size-4" aria-hidden="true" /> Current affairs
        </Link>

        <header className="mt-4 flex flex-wrap items-end justify-between gap-x-10 gap-y-5">
          <div className="max-w-3xl">
            <h1 className="text-4xl leading-[1.05] font-medium sm:text-5xl">
              <span className="block text-lg leading-normal font-normal tracking-normal text-muted-foreground">The week in one page</span>{" "}
              {range}
            </h1>
            <p className="mt-3 text-lg text-pretty text-muted-foreground">
              {digest.items.length} {digest.items.length === 1 ? "story" : "stories"} across {topics.length}{" "}
              {topics.length === 1 ? "topic" : "topics"}, Kerala first. Skim the headlines, open what you missed, then test
              yourself on the Static GK.
            </p>
          </div>
          <PrintButton />
        </header>

        <WeekDigest
          key={digest.slug}
          days={Array.from({ length: 7 }, (_, i) => addDays(digest.weekStart, i))}
          topics={topics}
          stories={stories}
        />

        <AiNote about="news" className="mt-12" />

        <nav aria-label="Other weeks" className="mt-6 flex flex-wrap justify-between gap-4 border-t pt-6 text-sm print:hidden">
          {digest.previous ? <WeekLink start={digest.previous} back /> : <span />}
          {digest.next && <WeekLink start={digest.next} />}
        </nav>
      </div>
    </BookmarksProvider>
  );
}

function WeekLink({ start, back = false }: { start: string; back?: boolean }) {
  return (
    <Link href={`/current-affairs/week/${start}`} className="inline-flex items-center gap-1 font-medium text-primary hover:underline">
      {back && <ChevronLeft className="size-4" aria-hidden="true" />}
      <span className="sr-only">{back ? "Previous week: " : "Next week: "}</span>
      {formatWeekRange(start, addDays(start, 6))}
      {!back && <ChevronRight className="size-4" aria-hidden="true" />}
    </Link>
  );
}
