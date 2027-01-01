import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, BellRing, CalendarDays, ExternalLink, Newspaper, Timer } from "lucide-react";
import { KeyDatesTimeline, NotificationDetails } from "@/components/content/key-dates";
import { PageToc } from "@/components/content/page-toc";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { JsonLd } from "@/components/seo/json-ld";
import { Button } from "@/components/ui/button";
import { formatCaDate, todayIST } from "@/lib/ca/constants";
import { getExamSyllabus, getSiteSettings } from "@/lib/content";
import { publicEnv } from "@/lib/env";
import {
  AGE_LIMITS,
  AGE_NOTES,
  AT_A_GLANCE,
  FAQ,
  GUIDE_CHECKED_ON,
  GUIDE_SOURCES,
  HOW_TO_APPLY,
  OBJECTIVE_SECTIONS,
  OFFICIAL_NOTIFICATIONS,
  OFFICIAL_PORTAL,
  QUALIFICATION_POINTS,
  SELECTION_NOTES,
  SELECTION_STAGES,
} from "@/lib/exam-guide";
import { openLastDate } from "@/lib/key-dates";
import { getPaidItems } from "@/lib/paid";
import { getPyqPapers } from "@/lib/pyq";
import { paperHref } from "@/lib/pyq-href";
import { defaultOgImage, examHref, features, siteConfig } from "@/lib/site";

/*
 * The exam guide: everything a candidate searches for about the 2026 recruitment (notification, salary,
 * eligibility, age, exam pattern, how to apply) on one page, with links into the papers, syllabus and current
 * affairs. Facts live in lib/exam-guide.ts; key dates come from the admin's key dates field.
 */

export const revalidate = 3600;

const PATH = "/kerala-high-court-assistant";
const TITLE = "Kerala High Court Assistant Recruitment 2026: Notification, Salary, Eligibility & Exam Pattern";
const DESCRIPTION =
  "Kerala High Court Assistant 2026 (Rec. No. 16/2026): 59 vacancies, pay ₹39,300–83,000, eligibility, age limit, exam pattern, syllabus, key dates and how to apply, from the official notification.";

/** While applications are open, the last date leads the title: it is what people search for then. */
function seoText(keyDatesMd: string) {
  const last = openLastDate(keyDatesMd, todayIST());
  if (!last) return { title: TITLE, description: DESCRIPTION };
  const by = last.extended ? "Extended to " : "";
  return {
    title: `Kerala High Court Assistant 2026: Last Date ${by}${last.day}, Eligibility, Salary & Exam Pattern`,
    description: `Last date to apply: ${last.day} ${last.year}${last.extended ? " (extended)" : ""}. Kerala High Court Assistant (Rec. No. 16/2026): 59 vacancies, pay ₹39,300–83,000, eligibility, exam pattern.`,
  };
}

export async function generateMetadata(): Promise<Metadata> {
  const { title, description } = seoText((await getSiteSettings()).keyDatesMd);
  return {
    title: { absolute: `${title} | ${siteConfig.name}` },
    description,
    alternates: { canonical: PATH },
    openGraph: { title, description, type: "article", url: PATH, images: [defaultOgImage] },
  };
}

const SECTIONS = [
  { id: "at-a-glance", label: "At a glance" },
  { id: "key-dates", label: "Key dates" },
  { id: "eligibility", label: "Eligibility" },
  { id: "exam-pattern", label: "Exam pattern" },
  { id: "how-to-apply", label: "How to apply" },
  { id: "prepare", label: "How to prepare" },
  { id: "faq", label: "FAQ" },
];

const ext = { target: "_blank", rel: "noopener noreferrer" } as const;

export default async function ExamGuidePage() {
  const [settings, exam, papers, paidItems] = await Promise.all([
    getSiteSettings(),
    getExamSyllabus(siteConfig.defaultExamSlug),
    getPyqPapers(),
    getPaidItems(),
  ]);
  const paidPapers = papers.some((p) => p.access === "bundle");
  const paidNews = paidItems.some((i) => i.kind === "current_affairs");
  const syllabusHref = examHref(exam?.slug);
  const checked = formatCaDate(GUIDE_CHECKED_ON);
  const faq = [
    ...FAQ,
    {
      q: `Is ${siteConfig.name} free?`,
      a: paidPapers || paidItems.length
        ? `Mostly. Topic practice${paidNews ? "" : ", daily current affairs"} and ${paidPapers ? "some of " : ""}the previous year papers are free. The rest is in low-cost bundles with a one-time price.`
        : "Yes. Topic practice, the previous year papers and current affairs are all free.",
    },
  ];

  return (
    // The article sits on the page's centre line from xl up, with the contents list to its left.
    <div className="container-page grid grid-cols-[minmax(0,1fr)] gap-10 py-8 sm:py-12 lg:grid-cols-[11rem_minmax(0,48rem)] lg:justify-center xl:grid-cols-[minmax(0,1fr)_minmax(0,48rem)_minmax(0,1fr)]">
      <GuideJsonLd faq={faq} {...seoText(settings.keyDatesMd)} />
      <PageToc sections={SECTIONS} className="hidden w-44 lg:block" />
      <article className="mx-auto w-full max-w-3xl min-w-0">
        <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Kerala High Court Assistant 2026" }]} />

        <header className="mt-4">
          <p className="text-sm font-medium text-primary">Exam guide · Recruitment No. 16/2026</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
            Kerala High Court Assistant Recruitment 2026
          </h1>
          <p className="mt-3 text-lg leading-relaxed text-pretty text-muted-foreground">
            The High Court of Kerala has notified 59 anticipated vacancies for the post of Assistant, on a pay scale of
            ₹39,300 – ₹83,000. Here is everything in the notification, in plain words: who can apply, the exam
            pattern, key dates and how to apply.
          </p>
          <p className="mt-3 text-sm text-muted-foreground">
            From the {GUIDE_SOURCES}. Last checked {checked}.{" "}
            <a href={OFFICIAL_NOTIFICATIONS} {...ext} className="font-medium text-primary underline-offset-4 hover:underline">
              Official notification
              <ExternalLink className="ml-1 inline size-3.5 align-[-2px]" aria-hidden="true" />
              <span className="sr-only">(opens in a new tab)</span>
            </a>
          </p>
        </header>

        <nav aria-label="On this page" className="mt-6 lg:hidden">
          <ul className="flex flex-wrap gap-2">
            {SECTIONS.map((s) => (
              <li key={s.id}>
                <a href={`#${s.id}`} className="inline-flex rounded-full border bg-card px-3 py-1.5 text-sm hover:bg-muted">
                  {s.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="mt-10 space-y-14">
          <Section id="at-a-glance" title="At a glance">
            <dl className="divide-y overflow-hidden rounded-2xl border bg-card">
              {AT_A_GLANCE.map((row) => (
                <div key={row.label} className="grid gap-1 px-4 py-3 sm:grid-cols-[11rem_1fr] sm:gap-4 sm:px-5">
                  <dt className="text-sm text-muted-foreground">{row.label}</dt>
                  <dd className="font-medium">{row.value}</dd>
                </div>
              ))}
            </dl>
          </Section>

          <Section id="key-dates" title="Key dates">
            <div className="rounded-2xl border bg-card p-5 sm:p-6">
              <KeyDatesTimeline md={settings.keyDatesMd} />
              <NotificationDetails md={settings.keyDatesMd} className="mt-6" />
              <p className="mt-6 flex items-start gap-2 border-t pt-4 text-sm text-muted-foreground">
                <BellRing className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
                <span>
                  Always confirm dates on the{" "}
                  <a href={OFFICIAL_PORTAL} {...ext} className="font-medium text-primary underline-offset-4 hover:underline">
                    official recruitment portal
                  </a>
                  . Apply early: the portal can get slow near the last date.
                </span>
              </p>
            </div>
          </Section>

          <Section id="eligibility" title="Eligibility">
            <h3 className="text-lg font-medium">Qualification</h3>
            <ul className="mt-3 list-disc space-y-2 pl-5 leading-relaxed">
              {QUALIFICATION_POINTS.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>

            <h3 className="mt-8 text-lg font-medium">Age limit</h3>
            <div className="mt-3 overflow-hidden rounded-2xl border bg-card">
              <table className="w-full text-left text-[0.9375rem]">
                <caption className="sr-only">Who can apply, by date of birth (both days included)</caption>
                <thead className="bg-muted/50 text-sm text-muted-foreground">
                  <tr>
                    <th scope="col" className="px-4 py-2.5 font-medium sm:px-5">Category</th>
                    <th scope="col" className="px-4 py-2.5 font-medium sm:px-5">Born between (both days included)</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {AGE_LIMITS.map((r) => (
                    <tr key={r.who}>
                      <th scope="row" className="px-4 py-3 font-medium sm:px-5">{r.who}</th>
                      <td className="px-4 py-3 tabular-nums sm:px-5">{r.born}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-muted-foreground">
              {AGE_NOTES.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          </Section>

          <Section id="exam-pattern" title="Selection process and exam pattern">
            <p className="leading-relaxed text-muted-foreground">
              Selection is in three stages. The objective and descriptive tests are held on the same day, one after the
              other.
            </p>
            <ol className="mt-4 divide-y rounded-2xl border bg-card">
              {SELECTION_STAGES.map((r, i) => (
                <li key={r.stage} className="px-4 py-4 sm:px-5">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                    <h3 className="font-medium">
                      <span className="text-muted-foreground tabular-nums">{i + 1}.</span> {r.stage}
                    </h3>
                    <p className="text-sm font-medium tabular-nums">
                      {r.marks} marks{r.time && <span className="text-muted-foreground"> · {r.time}</span>}
                    </p>
                  </div>
                  <p className="mt-1 text-[0.9375rem] leading-relaxed text-muted-foreground">{r.details}</p>
                </li>
              ))}
            </ol>

            <h3 className="mt-8 text-lg font-medium">Objective test: 100 marks, 75 minutes</h3>
            <ul className="mt-3 divide-y rounded-2xl border bg-card">
              {OBJECTIVE_SECTIONS.map((s) => (
                <li key={s.name} className="flex items-start justify-between gap-4 px-4 py-3 sm:px-5">
                  <span>
                    <span className="block font-medium">{s.name}</span>
                    {s.covers && <span className="mt-0.5 block text-sm text-muted-foreground">{s.covers}</span>}
                  </span>
                  <span className="shrink-0 font-medium tabular-nums">{s.marks} marks</span>
                </li>
              ))}
            </ul>
            {features.syllabus && (
              <p className="mt-3 text-sm">
                <Link href={syllabusHref} className="font-medium text-primary underline-offset-4 hover:underline">
                  See the full syllabus, topic by topic
                </Link>
                <span className="text-muted-foreground">, with previous year questions on each topic.</span>
              </p>
            )}

            <h3 className="mt-8 text-lg font-medium">How the marks count</h3>
            <ul className="mt-3 list-disc space-y-2 pl-5 leading-relaxed">
              {SELECTION_NOTES.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          </Section>

          <Section id="how-to-apply" title="How to apply">
            <ol className="space-y-3">
              {HOW_TO_APPLY.map((step, i) => (
                <li key={step} className="flex gap-3 leading-relaxed">
                  <span className="grid size-7 shrink-0 place-items-center rounded-full bg-primary-soft text-sm font-semibold text-primary-soft-foreground tabular-nums">
                    {i + 1}
                  </span>
                  <span className="pt-0.5">{step}</span>
                </li>
              ))}
            </ol>
            <div className="mt-5 flex flex-wrap gap-2">
              <Button asChild>
                <a href={OFFICIAL_PORTAL} {...ext}>
                  Open the recruitment portal <ExternalLink />
                  <span className="sr-only">(opens in a new tab)</span>
                </a>
              </Button>
            </div>
            <p className="mt-4 text-sm text-muted-foreground">
              Doubts about your application? The High Court&apos;s recruitment cell answers on 0484-2562235, on working days
              from 10 am to 4.30 pm.
            </p>
          </Section>

          <Section id="prepare" title="How to prepare">
            <p className="leading-relaxed text-muted-foreground">
              The quickest way to know this exam is to attempt its previous papers, then keep up with current affairs every
              day for the General Knowledge section.
            </p>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              {papers.length > 0 && (
                <PrepLink
                  href="/pyq"
                  icon={Timer}
                  title="Previous year papers"
                  text={`${papers.length} ${papers.length === 1 ? "paper" : "papers"} to attempt in full, with answers`}
                />
              )}
              <PrepLink href="/current-affairs" icon={Newspaper} title="Daily current affairs" text="A new edition every weekday, with sources" />
              {features.syllabus && exam && (
                <PrepLink
                  href={syllabusHref}
                  icon={CalendarDays}
                  title="Syllabus, topic by topic"
                  text={`${exam.totals.topics} topics with previous year questions`}
                />
              )}
              {papers.some((p) => p.type === "objective") && (
                <PrepLink href="/pyq/analysis" icon={ArrowRight} title="Topic-wise analysis" text="Which topics the papers ask most" />
              )}
            </div>
            {papers.length > 0 && (
              <ul className="mt-5 space-y-1.5 text-sm">
                {papers.map((p) => (
                  <li key={p.id}>
                    <Link href={paperHref(p)} className="font-medium text-primary underline-offset-4 hover:underline">
                      Kerala High Court Assistant {p.year} {p.type} question paper
                      {p.access === "free" ? " with answers" : ""}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Section id="faq" title="Frequently asked questions">
            <div className="divide-y rounded-2xl border bg-card">
              {faq.map((f) => (
                <details key={f.q} className="group px-4 py-1 sm:px-5">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-3 font-medium [&::-webkit-details-marker]:hidden">
                    <h3 className="text-base font-medium">{f.q}</h3>
                    <span aria-hidden="true" className="text-muted-foreground transition-transform group-open:rotate-45">
                      +
                    </span>
                  </summary>
                  <p className="pb-4 leading-relaxed text-muted-foreground">{f.a}</p>
                </details>
              ))}
            </div>
          </Section>
        </div>
      </article>
    </div>
  );
}

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="scroll-mt-4">
      <h2 id={`${id}-h`} className="mb-4 text-2xl font-semibold tracking-[-0.025em]">
        {title}
      </h2>
      {children}
    </section>
  );
}

function PrepLink({
  href,
  icon: Icon,
  title,
  text,
}: {
  href: string;
  icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean | "true" }>;
  title: string;
  text: string;
}) {
  return (
    <Link href={href} className="group flex items-center gap-4 rounded-2xl border bg-card p-4 transition-colors hover:border-primary/40">
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary-soft-foreground">
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{title}</span>
        <span className="block text-sm text-muted-foreground">{text}</span>
      </span>
      <ArrowRight
        className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary"
        aria-hidden="true"
      />
    </Link>
  );
}

/** The FAQ as structured data, plus the page as a dated article from the site. */
function GuideJsonLd({ faq, title, description }: { faq: { q: string; a: string }[]; title: string; description: string }) {
  const site = publicEnv.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  return (
    <JsonLd
      data={[
        {
          "@context": "https://schema.org",
          "@type": "Article",
          headline: title,
          description,
          url: `${site}${PATH}`,
          dateModified: GUIDE_CHECKED_ON,
          inLanguage: "en-IN",
          author: { "@type": "Organization", name: siteConfig.name, url: `${site}/` },
          publisher: { "@type": "Organization", name: siteConfig.name, logo: { "@type": "ImageObject", url: `${site}/icons/icon-512.png` } },
        },
        {
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
        },
      ]}
    />
  );
}
