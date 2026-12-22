import { desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { InlineAction } from "@/components/admin/form";
import { GrantAccessDialog } from "@/components/admin/grant-access-dialog";
import { PageHeader } from "@/components/admin/page-header";
import { Badge } from "@/components/ui/badge";
import { getDb, schema as s } from "@/db";
import { revokePurchase } from "@/lib/actions/admin/commerce";
import { bundleOptions } from "@/lib/admin/queries";

export const metadata = { title: "Purchases" };

const dateFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
const STATUS = ["created", "paid", "failed", "refunded"] as const;

export default async function AdminPurchasesPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status: raw } = await searchParams;
  const status = z.enum(STATUS).optional().catch(undefined).parse(raw);
  const db = getDb();
  const [rows, bundles] = await Promise.all([
    db
      .select({
        id: s.purchases.id,
        userId: s.purchases.userId,
        status: s.purchases.status,
        method: s.purchases.method,
        amount: s.purchases.amount,
        createdAt: s.purchases.createdAt,
        orderId: s.purchases.razorpayOrderId,
        paymentId: s.purchases.razorpayPaymentId,
        note: s.purchases.note,
        bundle: s.bundles.title,
        email: sql<string | null>`(select u.email from auth.users u where u.id = ${s.purchases.userId})`,
      })
      .from(s.purchases)
      .innerJoin(s.bundles, eq(s.bundles.id, s.purchases.bundleId))
      .where(status ? eq(s.purchases.status, status) : undefined)
      .orderBy(desc(s.purchases.createdAt))
      .limit(200),
    bundleOptions(),
  ]);

  return (
    <>
      <PageHeader
        title="Purchases"
        description={<>Latest 200. Razorpay webhooks are the source of truth for payment status. Payment mode and keys: <a href="/admin/payments" className="font-medium text-primary hover:underline">Payments</a>.</>}
        actions={<GrantAccessDialog bundles={bundles} />}
      />
      <div className="min-w-0">
          <nav aria-label="Filter by status" className="mb-3 flex flex-wrap gap-1">
            {[undefined, ...STATUS].map((st) => (
              <a
                key={st ?? "all"}
                href={st ? `/admin/purchases?status=${st}` : "/admin/purchases"}
                aria-current={status === st ? "page" : undefined}
                className={`rounded-lg px-3 py-1.5 text-sm font-medium capitalize ${status === st ? "bg-card shadow-sm ring-1 ring-border" : "text-muted-foreground hover:text-foreground"}`}
              >
                {st ?? "All"}
              </a>
            ))}
          </nav>
          {rows.length === 0 ? (
            <div className="rounded-xl border border-dashed p-10 text-center text-muted-foreground">No purchases.</div>
          ) : (
            <div className="relative overflow-x-auto rounded-xl border bg-card" tabIndex={0} role="region" aria-label="Purchases table">
              <table className="w-full text-sm">
                <thead className="border-b bg-muted/50 text-left text-xs tracking-wide text-muted-foreground uppercase">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Student</th>
                    <th className="px-4 py-3 font-semibold">Bundle</th>
                    <th className="px-4 py-3 text-right font-semibold">Amount</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 font-semibold">Date</th>
                    <th className="px-4 py-3"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {rows.map((r) => (
                    <tr key={r.id} className="align-top transition-colors hover:bg-subtle/60">
                      <td className="px-4 py-3">
                        <a href={`/admin/users/${r.userId}`} className="block font-medium whitespace-nowrap hover:text-primary">{r.email ?? "—"}</a>
                        {r.paymentId && <span className="mt-0.5 block font-mono text-xs text-muted-foreground">{r.paymentId}</span>}
                        {r.note && <span className="mt-0.5 block text-xs break-all text-muted-foreground">{r.note}</span>}
                      </td>
                      <td className="min-w-48 px-4 py-3">{r.bundle}</td>
                      <td className="px-4 py-3 text-right whitespace-nowrap tabular-nums">{r.method === "manual" ? "Granted" : `₹${(r.amount / 100).toFixed(2)}`}
                        {r.method === "demo" && <Badge variant="warning" className="ml-2">Demo</Badge>}
                      </td>
                      <td className="px-4 py-3">
                        <Badge className="capitalize" variant={r.status === "paid" ? "success" : r.status === "failed" ? "danger" : r.status === "refunded" ? "warning" : "neutral"}>
                          {r.status}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-muted-foreground">{dateFmt.format(r.createdAt)}</td>
                      <td className="px-4 py-2 text-right whitespace-nowrap">
                        {r.status === "paid" && (
                          <InlineAction action={revokePurchase} fields={{ id: r.id }} confirm="Revoke this student's access to the bundle?" className="text-danger-soft-foreground">
                            Revoke
                          </InlineAction>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
      </div>
    </>
  );
}
