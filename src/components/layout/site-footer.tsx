import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { HideOnPaths } from "@/components/layout/hide-on-paths";
import { Logo } from "@/components/layout/logo";
import { GUIDES } from "@/lib/guides";
import { getLegalPages } from "@/lib/legal";
import { Button } from "@/components/ui/button";
import { getExamSyllabus } from "@/lib/content";
import { getPaidItems } from "@/lib/paid";
import { getPyqPapers } from "@/lib/pyq";
import { examHref, features, siteConfig } from "@/lib/site";

type FooterLink = { href: string; label: string };

function FooterColumn({
  title,
  links,
  className,
}: {
  title: string;
  links: FooterLink[];
  className?: string;
}) {
  if (links.length === 0) return null;
  return (
    <div className={className}>
      <h2 className="font-sans text-sm font-semibold tracking-normal text-foreground">{title}</h2>
      <ul className="mt-4 space-y-3">
        {links.map((l) => (
          <li key={l.href}>
            <Link
              href={l.href}
              className="rounded-sm text-muted-foreground transition-colors hover:text-foreground"
            >
              {l.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Server component: the subject list comes from the same cached syllabus query as the pages. */
export async function SiteFooter() {
  const [exam, papers, policies, paidItems] = await Promise.all([
    getExamSyllabus(siteConfig.defaultExamSlug),
    getPyqPapers(),
    getLegalPages(),
    getPaidItems(),
  ]);
  const syllabusHref = examHref(exam?.slug);
  const year = new Date().getFullYear();

  const study: FooterLink[] = [
    { href: "/kerala-high-court-assistant", label: "HCA 2026 exam guide" },
    ...(features.syllabus ? [{ href: syllabusHref, label: "Syllabus" }] : []),
    { href: "/pyq", label: "Previous papers" },
    { href: "/pyq/analysis", label: "Topic-wise analysis" },
    { href: "/current-affairs", label: "Current affairs" },
    ...GUIDES.map((g) => ({ href: g.href, label: g.title })),
    // Nothing to sell while everything is free: the bundles page would be empty.
    ...(papers.some((p) => p.access === "bundle") || paidItems.length ? [{ href: "/bundles", label: "Bundles" }] : []),
  ];
  // Subject links lead into the syllabus pages, so they only show while study notes are on.
  const subjects: FooterLink[] = features.syllabus
    ? (exam?.subjects ?? []).map((s) => ({
        href: `${syllabusHref}#subject-${s.id}`,
        label: s.name,
      }))
    : [];
  const account: FooterLink[] = [
    { href: "/account", label: "My account" },
    { href: "/login", label: "Sign in" },
    { href: "/feedback", label: "Write to us" },
  ];

  // mt-16/24: always a clear gap between the page and the footer, however little the page holds.
  return (
    <footer className="mt-16 border-t bg-subtle sm:mt-24 print:hidden">
      <div className="container-page pt-14 sm:pt-16">
        {/* Closing call to action. Hidden on the home page (the hero has these buttons) and on test and result pages (they have their own next step). */}
        <HideOnPaths paths={["/"]} prefixes={["/tests/", "/results/"]}>
          <div className="mb-14 flex flex-col gap-6 rounded-2xl border bg-card px-6 py-8 sm:px-10 sm:py-10 md:flex-row md:items-center md:justify-between">
            <div className="max-w-lg">
              <p className="font-display text-2xl leading-tight font-semibold tracking-[-0.025em] text-balance sm:text-3xl">
                A little every day adds up.
              </p>
              <p className="mt-2 text-muted-foreground">
                {features.studyNotes
                  ? "Read one topic, answer five quick questions, and you\u2019re ahead of yesterday."
                  : "Attempt one past paper, go through every answer, and you\u2019re ahead of yesterday."}
              </p>
            </div>
            <div className="flex shrink-0 flex-col gap-3 sm:flex-row">
              {features.studyNotes ? (
                <>
                  <Button asChild size="lg">
                    <Link href={syllabusHref}>
                      Start studying <ArrowRight />
                    </Link>
                  </Button>
                  {/* No point offering the page the student is already on. */}
                  <HideOnPaths prefixes={["/pyq"]}>
                    <Button asChild size="lg" variant="outline">
                      <Link href="/pyq">Previous papers</Link>
                    </Button>
                  </HideOnPaths>
                </>
              ) : (
                <>
                  <HideOnPaths prefixes={["/pyq"]}>
                    <Button asChild size="lg">
                      <Link href="/pyq">
                        Previous papers <ArrowRight />
                      </Link>
                    </Button>
                  </HideOnPaths>
                  <HideOnPaths prefixes={["/current-affairs"]}>
                    <Button asChild size="lg" variant="outline">
                      <Link href="/current-affairs">Current affairs</Link>
                    </Button>
                  </HideOnPaths>
                </>
              )}
            </div>
          </div>
        </HideOnPaths>

        <div className="grid grid-cols-2 gap-x-8 gap-y-10 pb-14 sm:grid-cols-3 lg:grid-cols-[minmax(0,1.6fr)_repeat(3,minmax(0,1fr))]">
          <div className="col-span-2 sm:col-span-3 lg:col-span-1">
            <Link
              href="/"
              aria-label={`${siteConfig.name} home`}
              className="inline-block rounded-md"
            >
              <Logo className="text-[1.75rem]" />
            </Link>
            <p className="mt-4 max-w-sm leading-relaxed text-muted-foreground">
              {siteConfig.tagline}.{" "}
              {features.studyNotes
                ? "A study guide for every topic and previous year papers"
                : "Previous year papers and daily current affairs"}{" "}
              for the {exam?.name ?? "Kerala High Court Assistant"} exam, in English and Malayalam.
            </p>
            <p lang="ml" className="mt-2 max-w-sm text-sm text-muted-foreground">
              ശാന്തമായി പഠിക്കാം, ആത്മവിശ്വാസത്തോടെ വിജയിക്കാം.
            </p>
          </div>
          <FooterColumn title="Study" links={study} />
          <FooterColumn title="Account" links={account} className="sm:order-last" />
          {/* Not on phones: the Syllabus tab is one tap away. Between Study and Account from sm up. */}
          <FooterColumn title="Subjects" links={subjects} className="hidden sm:block" />
        </div>

        <nav aria-label="Policies" className="border-t pt-6 text-sm">
          <ul className="flex flex-wrap gap-x-6 gap-y-3">
            {policies.map((l) => (
              <li key={l.href}>
                <Link href={l.href} className="rounded-sm text-muted-foreground transition-colors hover:text-foreground">
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="flex flex-col gap-2 py-6 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {year} {siteConfig.name}. All rights reserved.
          </p>
          <p>Independent study resource, prepared with the help of AI. Not affiliated with the High Court of Kerala.</p>
        </div>
      </div>
    </footer>
  );
}
