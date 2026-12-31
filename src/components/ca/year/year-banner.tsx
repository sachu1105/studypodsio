import Link from "next/link";
import { DialArt } from "@/components/ca/year/dial-art";
import { storyCount, yearHref, type YearEdition } from "@/lib/ca/years";

/** The way in from the daily current affairs page. */
export function YearBanner({ edition }: { edition: YearEdition }) {
  return (
    <Link
      href={yearHref(edition.year)}
      className="year-stage group relative mt-8 flex min-h-36 items-center overflow-clip rounded-3xl py-6 pr-32 pl-5 sm:min-h-44 sm:pr-72 sm:pl-9"
    >
      <span>
        <span className="block font-display text-2xl leading-tight font-medium tracking-[-0.03em] sm:text-4xl">
          {edition.year} in current affairs
        </span>
        <span className="mt-2 block text-sm text-(--year-dim) sm:text-base">
          The year-end edition: {storyCount(edition)} stories by month and topic, with a self-test.
        </span>
        <span className="mt-3 block font-medium underline decoration-(--year-line) underline-offset-4 group-hover:decoration-current">
          Open the year
        </span>
      </span>
      <DialArt
        edition={edition}
        className="pointer-events-none absolute top-1/2 -right-28 size-64 -translate-y-1/2 transition-transform duration-700 ease-out group-hover:rotate-[30deg] motion-reduce:transition-none sm:-right-16 sm:size-96"
      />
    </Link>
  );
}
