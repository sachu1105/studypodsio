"use client";

import Link from "next/link";
import { BookOpenText, CircleUser, House, Newspaper, Timer } from "lucide-react";
import { useIsActive } from "@/components/layout/nav-link";
import { examHref, features } from "@/lib/site";
import { cn } from "@/lib/utils";

type NavItem = { href: string; label: string; icon: typeof House };

const items: NavItem[] = [
  { href: "/", label: "Home", icon: House },
  ...(features.studyNotes ? [{ href: examHref(), label: "Syllabus", icon: BookOpenText }] : []),
  { href: "/pyq", label: "Papers", icon: Timer },
  { href: "/current-affairs", label: "News", icon: Newspaper },
  { href: "/account", label: "Account", icon: CircleUser },
];

function Item({ href, label, icon: Icon }: NavItem) {
  const active = useIsActive(href);
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex min-h-14 flex-1 flex-col items-center justify-center gap-1 rounded-lg text-xs font-medium transition-colors",
        active ? "text-primary" : "text-muted-foreground hover:text-foreground",
      )}
    >
      <Icon className="size-5" aria-hidden="true" strokeWidth={active ? 2.25 : 1.75} />
      {label}
    </Link>
  );
}

/** Fixed bottom tab bar on phones: every section is one tap away. */
export function MobileNav() {
  return (
    <nav
      aria-label="Primary"
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden print:hidden"
    >
      <div className="mx-auto flex max-w-md items-stretch px-2">
        {items.map((item) => (
          <Item key={item.href} {...item} />
        ))}
      </div>
    </nav>
  );
}
