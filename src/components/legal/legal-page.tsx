import type { Metadata } from "next";
import Link from "next/link";
import { MarkdownContent } from "@/components/content/markdown";
import { formatPolicyDate, getLegalPages, getPolicy } from "@/lib/legal";
import { policyDefaults, type PolicySlug } from "@/lib/legal/defaults";
import { applyPayments } from "@/lib/legal/text";
import { takesPayments } from "@/lib/payments";
import { cn } from "@/lib/utils";

export const legalMetadata = (slug: PolicySlug): Metadata => ({
  title: policyDefaults[slug].label,
  description: policyDefaults[slug].description,
  alternates: { canonical: `/${slug}` },
});

/** One policy: its title, when it last changed, the text (Admin → Policies), and links to the others. */
export async function LegalPage({ slug }: { slug: PolicySlug }) {
  const [policy, pages, payments] = await Promise.all([getPolicy(slug), getLegalPages(), takesPayments()]);
  return (
    <article className="container-article py-8 sm:py-12">
      <h1 className="text-3xl font-medium sm:text-4xl">{policy.label}</h1>
      <p className="mt-2 text-sm text-muted-foreground">Last updated {formatPolicyDate(policy.updated)}</p>
      <p className="mt-5 text-lg leading-relaxed text-pretty text-muted-foreground">{policy.intro}</p>
      <MarkdownContent className="mt-8 leading-relaxed">{applyPayments(policy.bodyMd, payments)}</MarkdownContent>
      <nav aria-label="Policies" className="mt-12 border-t pt-6 print:hidden">
        <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
          {pages.map((p) => {
            const current = p.href === `/${slug}`;
            return (
              <li key={p.href}>
                <Link
                  href={p.href}
                  aria-current={current ? "page" : undefined}
                  className={cn(
                    "inline-flex min-h-8 items-center",
                    current ? "text-muted-foreground" : "font-medium text-primary hover:underline",
                  )}
                >
                  {p.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </article>
  );
}
