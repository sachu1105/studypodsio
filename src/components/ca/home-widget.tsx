import Link from "next/link";
import { ArrowRight, Newspaper, Timer } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CA_CATEGORY_LABELS, formatCaShort, formatWeekRange } from "@/lib/ca/constants";
import { getCaHomeWidget } from "@/lib/ca/queries";

/** Home page: this week's current affairs so far, and the latest weekly digest. */
export async function CaHomeWidget() {
  const { items, total, latestDigest } = await getCaHomeWidget();
  if (items.length === 0 && !latestDigest) return null;

  return (
    <section className="border-t" aria-labelledby="ca-home-heading">
      <div className="container-page py-14 sm:py-20">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-xl">
            <h2 id="ca-home-heading" className="text-3xl font-medium sm:text-4xl">
              This week&apos;s current affairs
            </h2>
            <p className="mt-2 text-muted-foreground">
              {total > 0
                ? `${total} ${total === 1 ? "story" : "stories"} so far, each in a few lines with its source.`
                : "New stories are added every morning."}
            </p>
          </div>
          <Link
            href="/current-affairs"
            className="group inline-flex items-center gap-1.5 rounded-md font-medium text-primary hover:text-primary-hover"
          >
            All current affairs
            <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
          </Link>
        </div>

        <div className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-5">
          <ul className="divide-y rounded-2xl border bg-card lg:col-span-3">
            {items.length === 0 ? (
              <li className="flex items-center gap-3 p-5 text-muted-foreground">
                <Newspaper className="size-5 shrink-0 text-primary" aria-hidden="true" />
                This week&apos;s first stories arrive soon.
              </li>
            ) : (
              items.map((item) => (
                <li key={item.id}>
                  <Link href={`/current-affairs#ca-${item.id}`} className="group block px-5 py-4 transition-colors hover:bg-subtle">
                    <span className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                      <Badge variant="primary">{CA_CATEGORY_LABELS[item.category]}</Badge>
                      <time dateTime={item.eventDate}>{formatCaShort(item.eventDate)}</time>
                    </span>
                    <span className="mt-1.5 block font-medium group-hover:text-primary">{item.title}</span>
                  </Link>
                </li>
              ))
            )}
          </ul>

          <div className="flex flex-col justify-between gap-5 rounded-2xl border bg-primary-soft/60 p-6 lg:col-span-2">
            {latestDigest ? (
              <>
                <div>
                  <Timer className="size-6 text-primary" aria-hidden="true" />
                  <h3 className="mt-3 text-lg font-semibold">Weekly digest</h3>
                  <p className="mt-1 text-muted-foreground">
                    {formatWeekRange(latestDigest.weekStart, latestDigest.weekEnd)}: {latestDigest.itemCount} stories on one
                    page, ready to revise or print.
                  </p>
                </div>
                <Button asChild className="self-start">
                  <Link href={`/current-affairs/week/${latestDigest.slug}`}>
                    Read the digest
                  </Link>
                </Button>
              </>
            ) : (
              <>
                <div>
                  <Timer className="size-6 text-primary" aria-hidden="true" />
                  <h3 className="mt-3 text-lg font-semibold">Weekly digest</h3>
                  <p className="mt-1 text-muted-foreground">Every Monday: last week&apos;s stories on one page, ready to revise or print.</p>
                </div>
                <Button asChild variant="outline" className="self-start">
                  <Link href="/current-affairs/revise">Quick revise</Link>
                </Button>
              </>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
