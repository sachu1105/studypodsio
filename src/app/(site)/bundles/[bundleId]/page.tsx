import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { z } from "zod";
import {
  BookOpenCheck,
  CheckCircle2,
  ChevronRight,
  Clock,
  Eye,
  FileQuestion,
  Lightbulb,
  Newspaper,
  PenLine,
  Repeat,
  Timer,
  type LucideIcon,
} from "lucide-react";
import { BuyButton } from "@/components/bundles/buy-button";
import { PurchaseCard } from "@/components/bundles/purchase-card";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getUser } from "@/lib/auth";
import { getBundlePage, type BundlePageData, type BundlePaper } from "@/lib/bundles";
import { getBundleLook } from "@/lib/looks";
import { activeCheckout } from "@/lib/payments";
import { FREE_ANSWER_PREVIEW } from "@/lib/pyq";
import { paperHref } from "@/lib/pyq-href";
import { fmtNum } from "@/lib/utils";
import { userHasBundle } from "@/lib/tests";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ bundleId: string }> };

/** The card's big pill button. */
const CTA = "h-12 w-full rounded-full text-base shadow-lg shadow-primary/20";

const loadBundle = cache(async (id: string) => (z.uuid().safeParse(id).success ? getBundlePage(id) : null));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const bundle = await loadBundle((await params).bundleId);
  if (!bundle) return { title: "Bundle not found" };
  return {
    title: bundle.title,
    description: bundle.description || `${contentsLine(bundle)}, for ${bundle.examTitle}. One-time price.`,
    alternates: { canonical: `/bundles/${bundle.id}` },
  };
}

export default async function BundlePage({ params }: Props) {
  const { bundleId } = await params;
  const bundle = await loadBundle(bundleId);
  if (!bundle) notFound();

  const user = await getUser();
  const [owned, checkout, look] = await Promise.all([
    user ? userHasBundle(user.id, bundle.id) : false,
    activeCheckout(),
    getBundleLook(bundle.id),
  ]);
  const empty = bundle.papers.length === 0 && bundle.extras.length === 0;

  return (
    <div className="container-page py-6 sm:py-10">
      <Breadcrumbs items={[{ label: "Previous year papers", href: "/pyq" }, { label: bundle.title }]} />

      <div className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <section aria-labelledby="bundle-title" className="min-w-0 lg:col-start-1 lg:row-start-1">
          <p className="text-sm font-medium text-primary">{bundle.examTitle}</p>
          <h1 id="bundle-title" className="mt-1 text-2xl font-medium tracking-tight sm:text-3xl">
            {bundle.title}
          </h1>
          {bundle.description && <p className="reading mt-3 text-muted-foreground">{bundle.description}</p>}

          <h2 className="mt-8 text-lg font-medium">What&apos;s included</h2>
          {empty ? (
            <p className="mt-3 rounded-xl border border-dashed p-5 text-muted-foreground">
              This bundle is being prepared. What it holds will appear here soon.
            </p>
          ) : (
            <ul className="mt-3 space-y-3">
              {bundle.papers.map((p) => (
                <IncludedPaper key={p.id} paper={p} owned={owned} />
              ))}
              {bundle.extras.map((x) => (
                <li key={x.href} className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border bg-card p-4 sm:p-5">
                  <div className="min-w-0 flex-1 basis-60">
                    <Link href={x.href} className="font-medium hover:text-primary hover:underline">
                      {x.title}
                    </Link>
                    <p className="mt-1 text-sm text-muted-foreground">{x.text}</p>
                  </div>
                  <Button asChild size="sm" variant="outline">
                    <Link href={x.href}>
                      <Eye /> {owned ? "Open" : "See the headlines"}
                    </Link>
                  </Button>
                </li>
              ))}
            </ul>
          )}

        </section>

        <aside
          aria-label="Purchase"
          className="min-w-0 lg:sticky lg:top-20 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-start"
        >
          <PurchaseCard
            priceInr={bundle.priceInr}
            compareAtInr={bundle.compareAtInr}
            contents={empty ? "" : `${contentsLine(bundle)}.`}
            hasPapers={bundle.papers.length > 0}
            hasNews={bundle.extras.length > 0}
            look={look}
            footnote={
              owned
                ? undefined
                : checkout === "razorpay"
                  ? "Secure payment by Razorpay · UPI, cards, net banking"
                  : checkout === "demo"
                    ? "Demo mode: no real payment is taken."
                    : undefined
            }
            cta={
              owned ? (
                <div className="space-y-3">
                  <Badge variant="success">
                    <CheckCircle2 /> You own this bundle
                  </Badge>
                  <Button asChild size="lg" className={CTA}>
                    {bundle.papers.length === 0 && bundle.extras.length > 0 ? (
                      <Link href={bundle.extras[0].href}>Start reading</Link>
                    ) : (
                      <Link href="/pyq">Go to the papers</Link>
                    )}
                  </Button>
                </div>
              ) : !user ? (
                <Button asChild size="lg" className={CTA}>
                  <Link href={`/login?next=${encodeURIComponent(`/bundles/${bundle.id}`)}`}>Sign in to buy</Link>
                </Button>
              ) : checkout ? (
                <BuyButton
                  checkout={checkout}
                  bundleId={bundle.id}
                  bundleTitle={bundle.title}
                  priceInr={bundle.priceInr}
                  className={CTA}
                />
              ) : (
                <p className="rounded-2xl bg-subtle p-4 text-sm text-muted-foreground">
                  Online payments aren&apos;t available yet. Please check back soon.
                </p>
              )
            }
          />
          {!owned && checkout === "razorpay" && (
            <p className="mt-3 px-4 text-center text-sm text-muted-foreground">
              By buying you agree to the{" "}
              <Link href="/terms" className="underline underline-offset-4 hover:text-foreground">
                terms
              </Link>{" "}
              and{" "}
              <Link href="/refunds" className="underline underline-offset-4 hover:text-foreground">
                refund policy
              </Link>
              .
            </p>
          )}
        </aside>

        {/* After the purchase card on phones, so the price comes right after what's included. */}
        <div className="min-w-0 lg:col-start-1 lg:row-start-2">
          {!empty && (
            <>
              <h2 className="text-lg font-medium lg:mt-4">What you get</h2>
              <ul className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2">
                {features(bundle).map((f) => (
                  <li key={f.title} className="flex gap-3 rounded-2xl border bg-card p-4">
                    <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary">
                      <f.icon className="size-[1.125rem]" aria-hidden="true" />
                    </span>
                    <span className="min-w-0">
                      <span className="block font-medium">{f.title}</span>
                      <span className="mt-0.5 block text-sm leading-relaxed text-muted-foreground">{f.text}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}

          {bundle.freePapers.length > 0 && (
            <>
              <h2 className="mt-10 text-lg font-medium">Also free, no purchase needed</h2>
              <ul className="mt-3 divide-y rounded-2xl border bg-card">
                {bundle.freePapers.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 p-4">
                    <span className="flex flex-wrap items-center gap-2">
                      <Link href={paperHref(p)} className="font-medium hover:text-primary hover:underline">
                        {p.year} {p.type === "objective" ? "objective" : "descriptive"} paper
                      </Link>
                      <Badge variant="success">Free</Badge>
                    </span>
                    <span className="flex gap-4 text-sm text-muted-foreground">
                      <span className="inline-flex items-center gap-1.5">
                        {p.type === "objective" ? (
                          <FileQuestion className="size-4" aria-hidden="true" />
                        ) : (
                          <PenLine className="size-4" aria-hidden="true" />
                        )}{" "}
                        {p.questionCount} questions
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Clock className="size-4" aria-hidden="true" /> {p.durationMinutes} min
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}

          {!empty && (
            <>
              <h2 className="mt-10 text-lg font-medium">Questions before you buy</h2>
              <div className="mt-3 space-y-3">
                {faqs(bundle, checkout).map((f, i) => (
                  <details key={f.q} open={i === 0} className="group rounded-2xl border bg-card">
                    <summary className="flex cursor-pointer list-none items-center gap-3 p-4 font-medium [&::-webkit-details-marker]:hidden">
                      <span className="min-w-0 flex-1">{f.q}</span>
                      <ChevronRight
                        className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90"
                        aria-hidden="true"
                      />
                    </summary>
                    <p className="border-t px-4 py-4 text-[0.9375rem] leading-relaxed text-muted-foreground">{f.a}</p>
                  </details>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/** "2 previous year papers with 200 questions, daily and weekly current affairs" */
function contentsLine({ papers, extras }: BundlePageData) {
  const questions = papers.reduce((sum, p) => sum + p.questionCount, 0);
  const news = extras.map((x) => (papers.length ? x.title.replace(/^[A-Z]/, (c) => c.toLowerCase()) : x.title));
  return [
    ...(papers.length ? [`${papers.length} previous year ${papers.length === 1 ? "paper" : "papers"} with ${questions} questions`] : []),
    ...news,
  ].join(", ");
}

const paperName = (p: BundlePaper) => `${p.year} ${p.type === "objective" ? "objective" : "descriptive"} paper`;

/** A paper in the pack: its shape, how its questions split across the syllabus, and a way to look inside. */
function IncludedPaper({ paper, owned }: { paper: BundlePaper; owned: boolean }) {
  const objective = paper.type === "objective";
  const max = Math.max(1, ...paper.subjects.map((s) => s.count));
  return (
    <li className="rounded-2xl border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <Link href={paperHref(paper)} className="font-medium hover:text-primary hover:underline">
            {paperName(paper)}
          </Link>
          <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              {objective ? (
                <FileQuestion className="size-4" aria-hidden="true" />
              ) : (
                <PenLine className="size-4" aria-hidden="true" />
              )}
              {paper.questionCount} questions
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Clock className="size-4" aria-hidden="true" /> {paper.durationMinutes} min
            </span>
            <span>{fmtNum(paper.totalMarks)} marks</span>
            {objective && paper.negativeMark > 0 && <span>−{fmtNum(paper.negativeMark)} per wrong</span>}
          </p>
        </div>
        <Button asChild size="sm" variant="outline">
          <Link href={paperHref(paper)}>
            <Eye /> {owned || !objective ? "Open paper" : `See ${FREE_ANSWER_PREVIEW} free answers`}
          </Link>
        </Button>
      </div>

      {paper.subjects.length > 1 && (
        <div className="mt-4 border-t pt-4">
          <p className="text-sm font-medium">Questions by section</p>
          <ul className="mt-2.5 space-y-2.5">
            {paper.subjects.map((s) => (
              <li key={s.name}>
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="min-w-0 truncate">{s.name}</span>
                  <span className="shrink-0 text-muted-foreground tabular-nums">{s.count}</span>
                </div>
                <div className="mt-1 h-1.5 rounded-full bg-muted" aria-hidden="true">
                  <div className="h-full rounded-full bg-primary" style={{ width: `${(s.count / max) * 100}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </li>
  );
}

/** What buying the pack gives, from what is in it. */
function features({ papers, extras }: BundlePageData): { icon: LucideIcon; title: string; text: string }[] {
  const objective = papers.filter((p) => p.type === "objective");
  const one = objective.length === 1 ? objective[0] : null;
  const questions = objective.reduce((n, p) => n + p.questionCount, 0);
  const news = extras.map((x) => ({ icon: Newspaper, title: x.title, text: x.text }));
  if (!objective.length) return news;
  return [
    {
      icon: Timer,
      title: "Exam mode",
      text: one
        ? `The real ${one.durationMinutes} minutes on the clock${one.negativeMark > 0 ? `, −${fmtNum(one.negativeMark)} for each wrong answer` : ""}, and your score at the end.`
        : "Each paper on its real clock with its real marking, and your score at the end.",
    },
    {
      icon: Lightbulb,
      title: "Practice mode",
      text: "No clock. See the right answer and why after every question, to learn as you go.",
    },
    {
      icon: BookOpenCheck,
      title: "Every answer explained",
      text: `All ${questions} answers with a short explanation, open to read any time.`,
    },
    {
      icon: Repeat,
      title: "Unlimited attempts",
      text: "Retake it as often as you like and watch your score climb. Pay once; it never expires.",
    },
    ...news,
  ];
}

const PAPER_FAQS = [
  {
    q: "Can I see the questions before I buy?",
    a: `Yes. Every question is open to read, and the answers to the first ${FREE_ANSWER_PREVIEW} are free, so you can judge the paper and the explanations first.`,
  },
  {
    q: "Is this the official answer key?",
    a: "Not unless the paper's page says its answers follow one. StudyPods prepares the answers and explanations with the help of AI, so mistakes are possible. If you think one is wrong, report it from the question and it will be checked and corrected.",
  },
];

/** Honest answers to what people ask before paying, from the bundle's own data. */
function faqs(
  bundle: BundlePageData,
  checkout: Awaited<ReturnType<typeof activeCheckout>>,
): { q: string; a: string }[] {
  const hasObjective = bundle.papers.some((p) => p.type === "objective");
  const list = [
    ...(hasObjective ? PAPER_FAQS : []),
    ...(bundle.extras.length
      ? [
          {
            q: "Can I see the current affairs before I buy?",
            a: "Yes. Every headline is free to read, with some full stories, so you can judge how they are written first.",
          },
        ]
      : []),
    {
      q: "How long do I keep access?",
      a: `For good. It's a one-time payment with no subscription${hasObjective ? ", and you can attempt the papers as many times as you like" : ""}.`,
    },
  ];
  const freeDescriptive = bundle.freePapers.find((p) => p.type === "descriptive");
  if (freeDescriptive) {
    list.push({
      q: `What about the ${freeDescriptive.year} descriptive paper?`,
      a: "It's free for everyone, no purchase needed: attempt it on the clock and practise each question. No official answer key is published for the descriptive test, so it has no model answers.",
    });
  }
  if (checkout === "razorpay") {
    list.push({
      q: "How do I pay?",
      a: "Through Razorpay, by UPI, card or net banking. The bundle unlocks as soon as the payment goes through.",
    });
  }
  return list;
}
