import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { GuideIcon } from "@/components/guides/guide-icon";
import { GUIDES } from "@/lib/guides";
import { defaultOgImage, siteConfig } from "@/lib/site";

const title = "Guides: Constitution, Space and Missiles";
const description = "Topics many exams share, each on a page you can search: the Constitution of India, and India's space missions and missiles.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/guides" },
  openGraph: { title: `${title} · ${siteConfig.name}`, description, images: [defaultOgImage] },
};

export default function GuidesPage() {
  return (
    <div className="container-page py-8 sm:py-14">
      <div className="mx-auto max-w-5xl">
        <h1 className="text-3xl leading-tight font-semibold tracking-[-0.03em] sm:text-5xl">Guides</h1>
        <p className="mt-3 max-w-xl text-pretty text-muted-foreground sm:text-lg">Topics that many exams share and people easily mix up. Each has a search, memory tricks and a quick drill.</p>
        <ul className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-4 sm:mt-10 md:grid-cols-2 md:gap-6">
          {GUIDES.map((g) => (
            <li key={g.href}>
              <Link href={g.href} className="group flex h-full flex-col rounded-3xl border bg-card p-6 transition-colors hover:border-primary/40 sm:p-8">
                <span className="grid size-14 place-items-center rounded-2xl bg-primary-soft text-primary-soft-foreground">
                  <GuideIcon icon={g.icon} className="size-7" />
                </span>
                <h2 className="mt-5 flex items-center gap-2 text-2xl font-semibold sm:text-3xl">
                  {g.title}
                  <ArrowRight className="size-5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-1" aria-hidden="true" />
                </h2>
                <p className="mt-2 text-pretty text-muted-foreground">{g.text}</p>
                <span className="mt-auto flex flex-wrap gap-2 pt-6">
                  {g.inside.map((t) => (
                    <span key={t} className="rounded-full bg-muted px-3 py-1 text-sm text-muted-foreground">{t}</span>
                  ))}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
