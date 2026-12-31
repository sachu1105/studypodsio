import type { Metadata } from "next";
import Link from "next/link";
import { Package } from "lucide-react";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { Button } from "@/components/ui/button";
import { LookIcon } from "@/components/bundles/look-icon";
import { LOOK_BG, lookStyle, MESH_CHIP, PremiumMesh } from "@/components/bundles/premium-backdrop";
import { getActiveBundles } from "@/lib/bundles";
import { getBundleLook } from "@/lib/looks";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Bundles",
  description: "Previous year papers and current affairs for Kerala High Court Assistant preparation, in bundles with a one-time price.",
  alternates: { canonical: "/bundles" },
};
export const revalidate = 300;

export default async function BundlesPage() {
  const bundles = await Promise.all((await getActiveBundles()).map(async (b) => ({ ...b, look: await getBundleLook(b.id) })));

  return (
    <div className="container-page py-6 sm:py-10">
      <Breadcrumbs items={[{ label: "Previous year papers", href: "/pyq" }, { label: "Bundles" }]} />
      <h1 className="mt-5 text-2xl font-medium tracking-tight sm:text-3xl">Bundles</h1>
      <p className="mt-2 text-muted-foreground">Pay once. No subscription.</p>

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
            <li key={b.id} className="flex flex-col overflow-hidden rounded-2xl border bg-card p-5">
              <div className={cn("relative isolate -mx-5 -mt-5 mb-4 flex h-24 flex-wrap content-end items-end gap-2 overflow-hidden p-4 text-xs font-medium", LOOK_BG)} style={lookStyle(b.look.color)}>
                <PremiumMesh color={b.look.color} animation={b.look.animation} />
                <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1", MESH_CHIP)}>
                  <LookIcon name={b.look.icon} className="size-3.5" /> {b.look.label || "Full access pack"}
                </span>
                {b.look.offer && <span className={cn("rounded-full px-2.5 py-1", MESH_CHIP)}>{b.look.offer}</span>}
              </div>
              <h2 className="text-lg font-medium leading-snug">{b.title}</h2>
              {b.description && <p className="mt-1.5 line-clamp-3 text-[0.9375rem] text-muted-foreground">{b.description}</p>}
              <p className="mt-3 text-sm text-muted-foreground">
                {[
                  b.paperCount > 0 && `${b.paperCount} previous year ${b.paperCount === 1 ? "paper" : "papers"}`,
                  ...b.extras.map((x) => x.title),
                ]
                  .filter(Boolean)
                  .join(" · ")}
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
