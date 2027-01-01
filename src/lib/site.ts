/**
 * Features students can see.
 *
 * syllabus: the syllabus page and a page per topic, with that topic's previous year questions. A topic shows
 * notes only when an admin has written some, so no topic page ever has an empty notes section.
 *
 * studyNotes: wording that promises notes for every topic (home page pitch, site description, share card).
 * Off until most topics have notes. The data and code stay; set it to true (and redeploy) to bring it back.
 */
export const features = {
  syllabus: true,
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

/** "guides" opens the dropdown of special topics (src/lib/guides), so new ones never lengthen the menu. */
export const mainNav: readonly { href: string; label: string; menu?: "guides" }[] = [
  ...(features.syllabus ? [{ href: examHref(), label: "Syllabus" }] : []),
  { href: "/guides", label: "Guides", menu: "guides" },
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
