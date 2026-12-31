import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { z } from "zod";
import { BookmarksProvider } from "@/components/ca/bookmarks";
import { CategoryChips } from "@/components/ca/category-chips";
import { UnlockProvider } from "@/components/bundles/unlock-dialog";
import { UnlockCard } from "@/components/ca/unlock";
import { ReviseDeck } from "@/components/ca/revise-deck";
import { AiNote } from "@/components/legal/ai-note";
import { MarkdownContent } from "@/components/content/markdown";
import { CA_CATEGORIES, CA_CATEGORY_LABELS } from "@/lib/ca/constants";
import { getReviseItems } from "@/lib/ca/queries";
import { getOffers } from "@/lib/offers";
import { getLock } from "@/lib/paid";

export const metadata: Metadata = {
  title: "Quick revise: current affairs",
  description: "Revise the last seven days of current affairs one story at a time.",
  alternates: { canonical: "/current-affairs/revise" },
};

const paramsSchema = z.object({ category: z.enum(CA_CATEGORIES).optional().catch(undefined) });

export default async function RevisePage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const { category } = paramsSchema.parse(await searchParams);
  const [items, lock] = await Promise.all([getReviseItems(category), getLock("current_affairs")]);

  return (
    <UnlockProvider offers={await getOffers(lock)}>
      <BookmarksProvider>
        <div className="container-page py-8 sm:py-12">
          <Link href="/current-affairs" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
            <ChevronLeft className="size-4" aria-hidden="true" /> Current affairs
          </Link>
          <h1 className="mt-3 text-3xl font-medium sm:text-4xl">Quick revise</h1>
          <p className="mt-2 text-lg text-muted-foreground">
            The last seven days{category ? ` of ${CA_CATEGORY_LABELS[category].toLowerCase()}` : ""}, one story at a time.
          </p>
          <AiNote about="news" className="mt-3" />
          <div className="mt-5">
            <CategoryChips
              active={category}
              label="Revise one category"
              href={(c) => (c ? `/current-affairs/revise?category=${c}` : "/current-affairs/revise")}
            />
          </div>

          <div className="mt-8">
            {lock ? (
              <UnlockCard lock={lock} className="mx-auto max-w-2xl">
                Quick revise goes through the last seven days one story at a time.
              </UnlockCard>
            ) : items.length === 0 ? (
              <div className="mx-auto max-w-2xl rounded-xl border border-dashed p-10 text-center text-muted-foreground">
                Nothing to revise from the last seven days{category ? " in this category" : ""}.{" "}
                <Link href="/current-affairs" className="font-medium text-primary hover:underline">
                  See all current affairs
                </Link>
              </div>
            ) : (
              <ReviseDeck
                key={category ?? "all"}
                items={items}
                summaries={items.map((i) => (
                  <MarkdownContent key={i.id} className="leading-relaxed">
                    {i.summaryMd}
                  </MarkdownContent>
                ))}
              />
            )}
          </div>
        </div>
      </BookmarksProvider>
    </UnlockProvider>
  );
}
