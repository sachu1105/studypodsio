import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { PageHeader } from "@/components/admin/page-header";
import { Badge } from "@/components/ui/badge";
import { requireAdmin } from "@/lib/auth";
import { formatPolicyDate, getPolicyForEdit } from "@/lib/legal";
import { POLICY_SLUGS } from "@/lib/legal/defaults";
import { takesPayments } from "@/lib/payments";

export const metadata = { title: "Policies" };
export const dynamic = "force-dynamic";

export default async function AdminPoliciesPage() {
  await requireAdmin();
  const [policies, payments] = await Promise.all([Promise.all(POLICY_SLUGS.map(getPolicyForEdit)), takesPayments()]);
  return (
    <>
      <PageHeader title="Policies" description="The pages linked at the bottom of the site. Changes go live when you save." />
      <ul className="max-w-3xl divide-y rounded-xl border bg-card">
        {policies.map((p) => (
          <li key={p.slug}>
            <Link href={`/admin/policies/${p.slug}`} className="group flex items-center gap-4 px-4 py-4 sm:px-5">
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="font-medium group-hover:text-primary">{p.label}</span>
                  {p.slug === "refunds" && !payments && <Badge>Hidden while payments are off</Badge>}
                </span>
                <span className="mt-0.5 block text-sm text-muted-foreground">Last updated {formatPolicyDate(p.updated)}</span>
              </span>
              <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
