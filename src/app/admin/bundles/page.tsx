import { and, asc, count, eq, ne, sum } from "drizzle-orm";
import { ExternalLink, Gift, IndianRupee, Newspaper, Package, Receipt, ScrollText, ShoppingBag, Tag, Users } from "lucide-react";
import Link from "next/link";
import { BundleDialog } from "@/components/admin/bundle-dialog";
import { ActionForm, SubmitButton } from "@/components/admin/form";
import { PageHeader } from "@/components/admin/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getDb, schema as s } from "@/db";
import { setBundleFreeForNow } from "@/lib/actions/admin/commerce";
import { examOptions, sellableItems } from "@/lib/admin/queries";
import { activeCheckout, getPaymentMode } from "@/lib/payments";

export const metadata = { title: "Bundles" };

const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;
const MAX_ITEMS = 6;

export default async function AdminBundlesPage() {
  const db = getDb();
  const [bundles, sellable, sales, exams, paymentMode, checkout] = await Promise.all([
    db.select().from(s.bundles).orderBy(asc(s.bundles.title)),
    sellableItems(),
    db
      .select({ bundleId: s.purchases.bundleId, n: count(), paise: sum(s.purchases.amount) })
      .from(s.purchases)
      .where(and(eq(s.purchases.status, "paid"), ne(s.purchases.method, "demo")))
      .groupBy(s.purchases.bundleId),
    examOptions(),
    getPaymentMode(),
    activeCheckout(),
  ]);

  const sold = new Map(sales.map((x) => [x.bundleId, { n: Number(x.n), rupees: Math.round(Number(x.paise ?? 0) / 100) }]));

  const totals = {
    onSale: bundles.filter((b) => b.isActive).length,
    students: sales.reduce((a, x) => a + Number(x.n), 0),
    revenue: [...sold.values()].reduce((a, x) => a + x.rupees, 0),
  };

  return (
    <>
      <PageHeader
        title="Bundles"
        description="Whatever you put in a bundle is paid while the bundle is on sale. Everything else is free. You can prepare bundles while payments are off."
        actions={
          <>
            <Button asChild variant="outline" size="sm">
              <Link href="/admin/payments">
                Payments:{" "}
                <span className={checkout === "razorpay" ? "text-success" : checkout === "demo" ? "text-warning-soft-foreground" : "text-muted-foreground"}>
                  {checkout === "razorpay" ? "Razorpay" : checkout === "demo" ? "Demo" : paymentMode === "razorpay" ? "Keys missing" : "Off"}
                </span>
              </Link>
            </Button>
            <BundleDialog exams={exams} items={sellable} paymentsOn={Boolean(checkout)} />
          </>
        }
      />

      {bundles.length > 0 && (
        <div className="mb-6 grid grid-cols-3 gap-2 sm:max-w-xl">
          <Stat icon={ShoppingBag} label="On sale" value={`${totals.onSale} of ${bundles.length}`} />
          <Stat icon={Users} label="Students" value={totals.students.toLocaleString("en-IN")} />
          <Stat icon={IndianRupee} label="Earned" value={inr(totals.revenue)} />
        </div>
      )}

      {bundles.length === 0 ? (
        <div className="flex flex-col items-center rounded-xl border border-dashed px-4 py-12 text-center">
          <span className="inline-flex size-12 items-center justify-center rounded-full bg-primary-soft text-primary">
            <Package className="size-6" aria-hidden="true" />
          </span>
          <h2 className="mt-3 font-medium">No bundles yet</h2>
          <p className="mt-1 max-w-sm text-sm text-muted-foreground">Create a paid pack and tick what it unlocks: previous papers, current affairs or both.</p>
          <div className="mt-4">
            <BundleDialog exams={exams} items={sellable} paymentsOn={Boolean(checkout)} />
          </div>
        </div>
      ) : (
        <ul className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2 2xl:grid-cols-3">
          {bundles.map((b) => {
            const inside = sellable.filter((x) => x.bundle?.id === b.id);
            const sale = sold.get(b.id) ?? { n: 0, rupees: 0 };
            return (
              <li key={b.id} className="flex flex-col rounded-xl border bg-card">
                <div className="p-4 sm:p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="font-medium">{b.title}</h2>
                      {b.description && <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{b.description}</p>}
                    </div>
                    {b.isActive ? (
                      <Badge variant="success">On sale</Badge>
                    ) : (
                      <Badge variant="primary">Free for now</Badge>
                    )}
                  </div>

                  <p className="mt-4 flex items-baseline gap-1.5">
                    <span className="text-3xl font-semibold tracking-tight tabular-nums">{inr(b.priceInr)}</span>
                    <span className="text-sm text-muted-foreground">one-time</span>
                  </p>

                  <dl className="mt-4 grid grid-cols-3 gap-2 text-sm">
                    <MiniStat label="Inside" value={inside.length} />
                    <MiniStat label="Students" value={sale.n} />
                    <MiniStat label="Earned" value={inr(sale.rupees)} />
                  </dl>
                </div>

                <div className="flex-1 border-t px-4 py-3 sm:px-5">
                  <p className="text-sm font-medium">What&apos;s inside</p>
                  {inside.length === 0 ? (
                    <p className="mt-1 text-sm text-muted-foreground">Nothing yet. Press Edit and tick what it unlocks.</p>
                  ) : (
                    <ul className="mt-1 space-y-0.5">
                      {inside.slice(0, MAX_ITEMS).map((x) => {
                        const Icon = x.group === "Current affairs" ? Newspaper : ScrollText;
                        return (
                          <li key={x.key}>
                            <Link href={x.href} className="-mx-2 flex items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-muted">
                              <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                              <span className="min-w-0 flex-1 truncate">{x.title}</span>
                              {/* Left over from when papers had their own switch; either button below lines them up. */}
                              {x.paid !== b.isActive && <Badge variant="warning">{x.paid ? "Still locked" : "Still free"}</Badge>}
                              {!x.published && <Badge variant="outline">Draft</Badge>}
                            </Link>
                          </li>
                        );
                      })}
                      {inside.length > MAX_ITEMS && (
                        <li className="py-1 text-sm text-muted-foreground">and {inside.length - MAX_ITEMS} more</li>
                      )}
                    </ul>
                  )}
                  {b.isActive && inside.length > 0 && !checkout && (
                    <p className="mt-2 rounded-lg bg-warning-soft p-3 text-sm text-warning-soft-foreground">
                      Students see this locked but can&apos;t buy it, because payments are off. Make it free for now, or{" "}
                      <Link href="/admin/payments" className="font-medium underline underline-offset-2">turn payments on</Link>.
                    </p>
                  )}
                  {!b.isActive && inside.length > 0 && (
                    <p className="mt-2 text-sm text-muted-foreground">Open to everyone until you put the bundle on sale.</p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 border-t px-4 py-3 sm:px-5">
                  <BundleDialog bundle={b} exams={exams} items={sellable} paymentsOn={Boolean(checkout)} />
                  {/* Both forms stay mounted (hidden when not needed) so the confirmation toast shows after the swap. */}
                  <ActionForm action={setBundleFreeForNow} className={b.isActive || inside.some((x) => x.paid) ? undefined : "hidden"}>
                    <input type="hidden" name="id" value={b.id} />
                    <input type="hidden" name="free" value="1" />
                    <SubmitButton variant="outline" size="sm" pendingText="Opening…">
                      <Gift /> Make free for now
                    </SubmitButton>
                  </ActionForm>
                  <ActionForm action={setBundleFreeForNow} className={!b.isActive || inside.some((x) => !x.paid) ? undefined : "hidden"}>
                    <input type="hidden" name="id" value={b.id} />
                    <input type="hidden" name="free" value="0" />
                    <SubmitButton variant="outline" size="sm" pendingText="Saving…">
                      <Tag /> Put on sale
                    </SubmitButton>
                  </ActionForm>
                  <Button asChild variant="ghost" size="sm">
                    <Link href="/admin/purchases">
                      <Receipt /> Purchases
                    </Link>
                  </Button>
                  <Button asChild variant="ghost" size="sm" className="ml-auto">
                    <Link href={`/bundles/${b.id}`} target="_blank">
                      <ExternalLink /> View on site
                    </Link>
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

function Stat({ icon: Icon, label, value }: { icon: typeof Users; label: string; value: string }) {
  return (
    <div className="rounded-xl border bg-card p-3">
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Icon className="size-3.5" aria-hidden="true" /> {label}
      </p>
      <p className="mt-1 text-lg font-semibold tabular-nums">{value}</p>
    </div>
  );
}

function MiniStat({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="rounded-lg bg-muted px-3 py-2">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-medium tabular-nums">{value}</dd>
    </div>
  );
}
