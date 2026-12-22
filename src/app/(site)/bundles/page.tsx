import type { Metadata } from "next";
import Link from "next/link";
import { Package } from "lucide-react";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { Button } from "@/components/ui/button";
import { getActiveBundles } from "@/lib/bundles";

export const metadata: Metadata = {
  title: "Paper bundles",
  description: "Previous year paper bundles for Kerala High Court Assistant preparation. One-time price, unlimited attempts.",
};
export const revalidate = 300;

export default async function BundlesPage() {
  const bundles = await getActiveBundles();

  return (
    <div className="container-page py-6 sm:py-10">
      <Breadcrumbs items={[{ label: "Previous year papers", href: "/pyq" }, { label: "Bundles" }]} />
      <h1 className="mt-5 text-2xl font-medium tracking-tight sm:text-3xl">Paper bundles</h1>
      <p className="mt-2 text-muted-foreground">One-time price. Unlimited attempts, answers and explanations.</p>

      {bundles.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-dashed p-8 text-center">
          <Package className="mx-auto size-8 text-muted-foreground" aria-hidden="true" />
          <p className="mt-3 font-medium">No bundles yet</p>
          <p className="mt-1 text-sm text-muted-foreground">Free previous year papers are available now.</p>
          <Button asChild variant="outline" className="mt-4">
            <Link href="/pyq">See the papers</Link>
          </Button>
        </div>
      ) : (
        <ul className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2">
          {bundles.map((b) => (
            <li key={b.id} className="flex flex-col rounded-2xl border bg-card p-5">
              <h2 className="text-lg font-medium leading-snug">{b.title}</h2>
              {b.description && <p className="mt-1.5 line-clamp-3 text-[0.9375rem] text-muted-foreground">{b.description}</p>}
              <p className="mt-3 text-sm text-muted-foreground">
                {b.paperCount} previous year {b.paperCount === 1 ? "paper" : "papers"}
              </p>
              <div className="mt-4 flex items-center justify-between gap-3 sm:mt-auto sm:pt-4">
                <span className="text-xl font-semibold">₹{b.priceInr}</span>
                <Button asChild>
                  <Link href={`/bundles/${b.id}`}>View bundle</Link>
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
