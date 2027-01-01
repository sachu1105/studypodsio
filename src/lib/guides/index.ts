/*
 * Special topics that many exams share. The menu has one "Guides" entry for all of them, so adding a guide here
 * puts it in the desktop dropdown, on /guides, in the footer and in the sitemap without the menu growing.
 */
export type Guide = {
  href: string;
  /** Other addresses that belong to it. */
  also?: string[];
  title: string;
  /** Under the title in the dropdown. */
  short: string;
  /** On the card on /guides. */
  text: string;
  inside: string[];
  icon: "constitution" | "space";
};

export const GUIDES_HREF = "/guides";

export const GUIDES: Guide[] = [
  {
    href: "/constitution",
    title: "Constitution",
    short: "Search any Article by number",
    text: "Search any Article by number or topic. See what it says, what changed, and a trick to remember the number.",
    inside: ["All Articles", "12 Schedules", "Amendments", "Number drill"],
    icon: "constitution",
  },
  {
    href: "/guides/space",
    also: ["/guides/missiles"],
    title: "Space & Missiles",
    short: "ISRO missions and DRDO missiles",
    text: "India's space missions year by year, and its missiles side by side, with the pairs people mix up.",
    inside: ["Timeline", "Missile ranges", "Easy to mix up", "Mission drill"],
    icon: "space",
  },
];

/** Every address that selects "Guides" in the menus. */
export const GUIDE_PATHS = [GUIDES_HREF, ...GUIDES.flatMap((g) => [g.href, ...(g.also ?? [])])];
