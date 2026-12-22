/**
 * Features students can see. Topic notes and quick checks aren't ready yet (not enough content), so the
 * syllabus pages, their links and every mention of notes are hidden. The data and code stay; set this to
 * true (and redeploy) to bring them back.
 */
export const features = {
  studyNotes: false,
} as const;

export const siteConfig = {
  name: "StudyPods",
  tagline: "Calm, focused exam prep",
  description: features.studyNotes
    ? "Kerala High Court Assistant (HCA) exam preparation: free study notes for every syllabus topic, quick practice questions, previous year question papers with answers, and Kerala current affairs."
    : "Kerala High Court Assistant (HCA) exam preparation: previous year question papers to attempt in full, with answers and topic-wise analysis, and daily Kerala current affairs.",
  /** How students search for the exam. Used in titles and structured data. */
  examSeoName: "Kerala High Court Assistant (HCA)",
  /** The exam the site currently launches with. More exams can be added later. */
  defaultExamSlug: "kerala-hc-assistant",
  locale: "en_IN",
} as const;

export const examHref = (slug: string = siteConfig.defaultExamSlug) => `/exams/${slug}`;

export const mainNav: readonly { href: string; label: string }[] = [
  ...(features.studyNotes ? [{ href: examHref(), label: "Syllabus" }] : []),
  { href: "/pyq", label: "Previous papers" },
  { href: "/current-affairs", label: "Current affairs" },
];

/**
 * The site-wide share card (src/app/opengraph-image.tsx). Pages that set their own `openGraph` replace the
 * root one entirely, so they must list it again.
 */
export const defaultOgImage = {
  url: "/opengraph-image",
  width: 1200,
  height: 630,
  alt: features.studyNotes
    ? `${siteConfig.name}: topic guides and previous year papers for the Kerala High Court Assistant exam`
    : `${siteConfig.name}: previous year papers and current affairs for the Kerala High Court Assistant exam`,
};
