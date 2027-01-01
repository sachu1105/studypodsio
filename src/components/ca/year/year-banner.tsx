import { LockKeyhole } from "lucide-react";
import Link from "next/link";
import { UnlockTrigger } from "@/components/bundles/unlock-dialog";
import { DialArt } from "@/components/ca/year/dial-art";
import { storyCount, yearHref, type YearEdition } from "@/lib/ca/years";
import type { Lock } from "@/lib/paid";

/** The way in from the daily current affairs page. While it is locked, pressing it opens the payment pop-up. */
export function YearBanner({ edition, lock }: { edition: YearEdition; lock: Lock | null }) {
  const href = yearHref(edition.year);
  return (
    <section
      aria-label={`${edition.year} in current affairs`}
      className="year-stage group relative mt-8 flex min-h-36 items-center overflow-clip rounded-3xl py-6 pr-32 pl-5 sm:min-h-34 sm:py-5 sm:pr-60 sm:pl-8"
    >
      <div>
        <span className="block font-display text-2xl leading-tight font-medium tracking-[-0.03em] sm:text-3xl">
          {edition.year} in current affairs
        </span>
        <span className="mt-1.5 block text-sm text-(--year-dim) sm:text-base">
          The year-end edition: {storyCount(edition)} stories by month and topic, with a self-test.
        </span>
        {/* The first link covers the whole banner; the second sits above it. */}
        {lock ? (
          <span className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">
            <UnlockTrigger
              bundleId={lock.id}
              href={href}
              after={href}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-(--year-ink) px-4 font-medium whitespace-nowrap max-[359px]:px-3 max-[359px]:text-sm text-(--year-stage) after:absolute after:inset-0"
            >
              <LockKeyhole className="size-4" aria-hidden="true" /> Unlock for ₹{lock.priceInr.toLocaleString("en-IN")}
            </UnlockTrigger>
            <Link href={href} className="relative z-10 inline-flex min-h-11 items-center underline decoration-(--year-line) underline-offset-4 hover:decoration-current">
              See the headlines
            </Link>
          </span>
        ) : (
          <Link
            href={href}
            className="mt-2 inline-block font-medium underline decoration-(--year-line) underline-offset-4 group-hover:decoration-current after:absolute after:inset-0"
          >
            Open the year<span className="sr-only">: {edition.year} in current affairs</span>
          </Link>
        )}
      </div>
      <DialArt
        edition={edition}
        className="pointer-events-none absolute top-1/2 -right-28 size-64 -translate-y-1/2 transition-transform duration-700 ease-out group-hover:rotate-[30deg] motion-reduce:transition-none sm:-right-12 sm:size-72"
      />
    </section>
  );
}
