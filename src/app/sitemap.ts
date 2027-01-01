import type { MetadataRoute } from "next";
import { getLegalPages } from "@/lib/legal";
import { getActiveBundles } from "@/lib/bundles";
import { getCaSitemapEntries } from "@/lib/ca/queries";
import { yearHref } from "@/lib/ca/years";
import { getYearEditions } from "@/lib/ca/years/queries";
import { getArticles } from "@/lib/constitution";
import { articleHref } from "@/lib/constitution/href";
import { getSpaceGuide } from "@/lib/guides/space";
import { areaHref } from "@/lib/guides/space/types";
import { getActiveExams, getAllTopicPaths } from "@/lib/content";
import { getPyqPapers } from "@/lib/pyq";
import { paperHref } from "@/lib/pyq-href";
import { isDbConfigured } from "@/db";
import { publicEnv } from "@/lib/env";
import { features } from "@/lib/site";

export const revalidate = 3600;

/** Public pages only: home, exam syllabi, topic pages (notes are public; practice needs sign-in), bundles and current affairs. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const site = publicEnv.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  const entries: MetadataRoute.Sitemap = [{ url: `${site}/`, changeFrequency: "weekly", priority: 1 }];
  entries.push({ url: `${site}/kerala-high-court-assistant`, changeFrequency: "weekly", priority: 0.9 });
  entries.push({ url: `${site}/feedback`, changeFrequency: "yearly", priority: 0.3 });
  for (const p of await getLegalPages()) entries.push({ url: `${site}${p.href}`, changeFrequency: "yearly", priority: 0.2 });
  entries.push({ url: `${site}/guides`, changeFrequency: "monthly", priority: 0.6 });
  const { updated } = await getSpaceGuide();
  for (const area of ["space", "missiles"] as const) {
    entries.push({ url: `${site}${areaHref(area)}`, lastModified: updated, changeFrequency: "monthly", priority: 0.9 });
  }
  entries.push({ url: `${site}/constitution`, changeFrequency: "monthly", priority: 0.9 });
  for (const page of ["preamble", "schedules", "amendments"]) {
    entries.push({ url: `${site}/constitution/${page}`, changeFrequency: "yearly", priority: 0.6 });
  }
  for (const a of await getArticles()) {
    if (!a.omitted) entries.push({ url: `${site}${articleHref(a.id)}`, changeFrequency: "yearly", priority: a.fav ? 0.7 : 0.4 });
  }
  if (!isDbConfigured) return entries;

  const [exams, topics, bundles, ca, papers, years] = await Promise.all([
    getActiveExams(),
    getAllTopicPaths(),
    getActiveBundles(),
    getCaSitemapEntries(),
    getPyqPapers(),
    getYearEditions(),
  ]);
  if (papers.length) {
    entries.push({ url: `${site}/pyq`, changeFrequency: "monthly", priority: 0.8 });
    entries.push({ url: `${site}/pyq/analysis`, changeFrequency: "monthly", priority: 0.7 });
  }
  for (const p of papers) {
    entries.push({ url: `${site}${paperHref(p)}`, changeFrequency: "yearly", priority: 0.6 });
    if (p.type === "objective") entries.push({ url: `${site}${paperHref(p)}/analysis`, changeFrequency: "yearly", priority: 0.5 });
    // The timed version of a descriptive paper.
    else entries.push({ url: `${site}/descriptive/paper/${p.id}`, changeFrequency: "yearly", priority: 0.5 });
  }

  // Syllabus and topic pages only while study notes are switched on (they redirect otherwise).
  for (const exam of features.syllabus ? exams : []) {
    entries.push({ url: `${site}/exams/${exam.slug}`, changeFrequency: "weekly", priority: 0.9 });
  }
  for (const t of features.syllabus ? topics : []) {
    entries.push({
      url: `${site}/exams/${t.examSlug}/${t.topicSlug}`,
      lastModified: t.updatedAt,
      changeFrequency: "monthly",
      priority: 0.7,
    });
  }
  if (bundles.length) entries.push({ url: `${site}/bundles`, changeFrequency: "weekly", priority: 0.6 });
  for (const b of bundles) {
    entries.push({ url: `${site}/bundles/${b.id}`, changeFrequency: "monthly", priority: 0.5 });
  }
  entries.push({
    url: `${site}/current-affairs`,
    lastModified: ca.latest ?? undefined,
    changeFrequency: "daily",
    priority: 0.8,
  });
  entries.push({
    url: `${site}/current-affairs/revise`,
    lastModified: ca.latest ?? undefined,
    changeFrequency: "daily",
    priority: 0.5,
  });
  for (const e of ca.editions) {
    entries.push({
      url: `${site}/current-affairs/${e.date}`,
      lastModified: e.updatedAt ? new Date(e.updatedAt) : undefined,
      changeFrequency: "yearly",
      priority: 0.6,
    });
  }
  for (const e of years) {
    entries.push({ url: `${site}${yearHref(e.year)}`, lastModified: new Date(e.updated), changeFrequency: "monthly", priority: 0.8 });
  }
  for (const d of ca.digests) {
    entries.push({
      url: `${site}/current-affairs/week/${d.slug}`,
      // Dates come back from the data cache as strings.
      lastModified: new Date(d.updatedAt),
      changeFrequency: "monthly",
      priority: 0.6,
    });
  }
  return entries;
}
