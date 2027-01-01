"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { isActivePath } from "@/components/layout/nav-link";
import { TabIcon, type TabIconName } from "@/components/layout/tab-icons";
import { GUIDE_PATHS, GUIDES_HREF } from "@/lib/guides";
import { examHref, features } from "@/lib/site";
import { cn } from "@/lib/utils";

type NavItem = { href: string; label: string; icon: TabIconName; /** Other addresses that belong to this tab. */ also?: string[] };

const items: NavItem[] = [
  { href: "/", label: "Home", icon: "home" },
  ...(features.syllabus ? [{ href: examHref(), label: "Syllabus", icon: "syllabus" as const, also: ["/exams", "/descriptive/answers"] }] : []),
  { href: GUIDES_HREF, label: "Guides", icon: "guides", also: GUIDE_PATHS },
  {
    href: "/pyq",
    label: "Papers",
    icon: "papers",
    also: ["/tests", "/results", "/descriptive/paper", "/descriptive/results", "/bundles"],
  },
  { href: "/current-affairs", label: "News", icon: "news" },
];

/** The account is in the header, so its pages (and sign-in) select nothing here. */
const tabOf = (pathname: string) =>
  items.findIndex((item) => [item.href, ...(item.also ?? [])].some((href) => isActivePath(pathname, href)));

/**
 * True while the reader moves down the page; false again as soon as they move up a little. Always false near the top
 * and the end of the page, and while something marked data-keep-tab-bar (the practice questions) is on screen.
 */
function useHiddenOnScroll() {
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    let last = window.scrollY;
    const onScroll = () => {
      const end = document.documentElement.scrollHeight - window.innerHeight;
      // Clamped: iOS reports positions past both ends while the page bounces.
      const y = Math.min(Math.max(window.scrollY, 0), end);
      const moved = y - last;
      if (Math.abs(moved) < 8) return; // a resting thumb, not a scroll
      last = y;
      const keep = [...document.querySelectorAll("[data-keep-tab-bar]")].some((el) => {
        const { top, bottom } = el.getBoundingClientRect();
        return top < window.innerHeight && bottom > 0;
      });
      setHidden(moved > 0 && y > 80 && y < end - 80 && !keep);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return [hidden, setHidden] as const;
}

/**
 * Floating frosted-glass tab bar on phones: every section is one tap away. A soft highlight glides to the current tab.
 * Its height and gap are --mobile-nav-space (globals.css), which everything that sits above it uses.
 * Below 360px it is docked to the edges instead of floating, so each tab keeps a full fifth of a 320px screen.
 * Test screens don't have it (src/app/(focus)); they have their own Exit and Submit.
 */
export function MobileNav() {
  const pathname = usePathname();
  const [hidden, setHidden] = useHiddenOnScroll();
  const current = tabOf(pathname);

  // Move on tap, without waiting for the page to load. The real path takes over as soon as it changes.
  const [tapped, setTapped] = useState<number | null>(null);
  const [seenPath, setSeenPath] = useState(pathname);
  if (seenPath !== pathname) {
    setSeenPath(pathname);
    setTapped(null);
    setHidden(false);
  }
  const selected = tapped ?? current;

  // On a page outside every tab the highlight fades where it was, instead of sliding away first.
  const [position, setPosition] = useState(Math.max(current, 0));
  if (selected >= 0 && selected !== position) setPosition(selected);

  return (
    <nav
      aria-label="Primary"
      data-hidden={hidden || undefined}
      onFocus={() => setHidden(false)}
      className="peer/tabs fixed inset-x-2 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 mx-auto h-16 max-w-md rounded-[1.75rem] border border-white/60 bg-linear-to-b from-card/90 to-card/85 p-1 max-[22.49rem]:inset-x-0 max-[22.49rem]:bottom-0 max-[22.49rem]:h-[calc(4rem+env(safe-area-inset-bottom))] max-[22.49rem]:rounded-none max-[22.49rem]:border-x-0 max-[22.49rem]:border-b-0 max-[22.49rem]:px-0 max-[22.49rem]:pb-[calc(0.25rem+env(safe-area-inset-bottom))] shadow-[0_10px_30px_-6px_rgb(0_0_0/0.22),0_0_0_1px_rgb(0_0_0/0.06),inset_0_1px_1px_rgb(255_255_255/0.9)] backdrop-blur-lg backdrop-saturate-180 transition-[translate] duration-300 ease-out data-hidden:translate-y-[calc(var(--mobile-nav-space)+1rem)] md:hidden dark:border-white/10 dark:shadow-[0_10px_30px_-6px_rgb(0_0_0/0.7),inset_0_1px_0_rgb(255_255_255/0.08)] print:hidden"
    >
      <div className="relative flex h-full">
        {/* Slides a little past the tab and settles back. */}
        <div
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute inset-y-0 left-0 rounded-3xl bg-primary-soft transition-[transform,opacity] duration-500 ease-[cubic-bezier(0.3,1.2,0.5,1)] max-[22.49rem]:rounded-2xl",
            selected < 0 && "opacity-0",
          )}
          style={{ width: `${100 / items.length}%`, transform: `translateX(${position * 100}%)` }}
        />
        {items.map(({ href, label, icon }, i) => {
          const active = i === selected;
          return (
            <Link
              key={href}
              href={href}
              onNavigate={() => setTapped(i)}
              aria-current={i === current ? "page" : undefined}
              className={cn(
                "group relative flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-3xl text-[0.6875rem] leading-4 tracking-[-0.015em] whitespace-nowrap transition-colors max-[22.49rem]:rounded-2xl duration-300",
                active ? "font-semibold text-primary-soft-foreground" : "font-medium text-muted-foreground hover:text-foreground",
              )}
            >
              <TabIcon
                name={icon}
                active={active}
                className={cn("size-6 transition-[scale] duration-300 group-active:scale-90", active && "scale-105")}
              />
              {label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
