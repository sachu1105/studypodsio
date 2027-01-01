import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { PageHeader } from "@/components/admin/page-header";
import { PolicyEditor } from "@/components/admin/policy-editor";
import { Button } from "@/components/ui/button";
import { requireAdmin } from "@/lib/auth";
import { formatPolicyDate, getPolicyForEdit } from "@/lib/legal";
import { POLICY_SLUGS, policyDefaults, type PolicySlug } from "@/lib/legal/defaults";
import { takesPayments } from "@/lib/payments";

type Props = { params: Promise<{ slug: string }> };

const isPolicy = (slug: string): slug is PolicySlug => (POLICY_SLUGS as readonly string[]).includes(slug);

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  return { title: isPolicy(slug) ? policyDefaults[slug].label : "Policy not found" };
}

export default async function AdminPolicyPage({ params }: Props) {
  await requireAdmin();
  const { slug } = await params;
  if (!isPolicy(slug)) notFound();
  const [policy, payments] = await Promise.all([getPolicyForEdit(slug), takesPayments()]);
  const { intro, bodyMd } = policyDefaults[slug];
  const live = slug !== "refunds" || payments;
  return (
    <>
      <PageHeader
        title={policy.label}
        description={
          live
            ? `Last updated ${formatPolicyDate(policy.updated)}. Saving a change sets this to today.`
            : "Hidden from students while payments are off. You can still edit it."
        }
        back={{ href: "/admin/policies", label: "Policies" }}
        actions={
          live && (
            <Button asChild variant="outline" size="sm">
              <Link href={`/${slug}`} target="_blank">
                <ExternalLink /> View page
              </Link>
            </Button>
          )
        }
      />
      <PolicyEditor
        key={slug}
        slug={slug}
        saved={{ intro: policy.intro, bodyMd: policy.bodyMd }}
        original={{ intro, bodyMd }}
        payments={payments}
      />
    </>
  );
}
