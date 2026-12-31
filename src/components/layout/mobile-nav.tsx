"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { isActivePath } from "@/components/layout/nav-link";
import { TabIcon, type TabIconName } from "@/components/layout/tab-icons";
import { examHref, features } from "@/lib/site";
import { cn } from "@/lib/utils";

type NavItem = { href: string; label: string; icon: TabIconName };

const items: NavItem[] = [
  { href: "/", label: "Home", icon: "home" },
  ...(features.syllabus ? [{ href: examHref(), label: "Syllabus", icon: "syllabus" as const }] : []),
  { href: "/pyq", label: "Papers", icon: "papers" },
  { href: "/current-affairs", label: "News", icon: "news" },
  { href: "/constitution", label: "Articles", icon: "articles" },
  { href: "/account", label: "Account", icon: "account" },
];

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
 */
export function MobileNav() {
  const pathname = usePathname();
  const [hidden, setHidden] = useHiddenOnScroll();
  // Signed out, the Account tab leads to the sign-in page.
  const section = pathname === "/login" ? "/account" : pathname;
  const current = items.findIndex((item) => isActivePath(section, item.href));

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
      className="peer/tabs fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 mx-auto h-16 max-w-md rounded-full border border-white/60 bg-linear-to-b from-card/85 to-card/75 p-1.5 shadow-[0_10px_30px_-6px_rgb(0_0_0/0.22),0_0_0_1px_rgb(0_0_0/0.06),inset_0_1px_1px_rgb(255_255_255/0.9)] backdrop-blur-lg backdrop-saturate-180 transition-[translate] duration-300 ease-out data-hidden:translate-y-[calc(var(--mobile-nav-space)+1rem)] md:hidden dark:border-white/10 dark:shadow-[0_10px_30px_-6px_rgb(0_0_0/0.7),inset_0_1px_0_rgb(255_255_255/0.08)] print:hidden"
    >
      <div className="relative flex h-full">
        {/* Slides a little past the tab and settles back. */}
        <div
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute inset-y-0 left-0 rounded-full bg-foreground/[0.07] transition-[transform,opacity] duration-500 ease-[cubic-bezier(0.3,1.2,0.5,1)] dark:bg-foreground/10",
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
                "group relative flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-full text-[0.6875rem] leading-4 transition-colors duration-300",
                active ? "font-semibold text-primary" : "font-medium text-muted-foreground hover:text-foreground",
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
