"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

export function isActivePath(pathname: string, href: string, exact = false) {
  if (exact || href === "/") return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function useIsActive(href: string, exact = false) {
  return isActivePath(usePathname(), href, exact);
}

/** One item of the header menu, a link or a dropdown. */
export const navItemClass = (active: boolean) =>
  cn(
    "inline-flex h-8 items-center rounded-full px-4 text-sm font-medium transition-colors",
    active ? "bg-card text-foreground shadow-sm ring-1 ring-border" : "text-muted-foreground hover:bg-muted hover:text-foreground",
  );

export function NavLink({ href, children }: { href: string; children: React.ReactNode }) {
  const active = useIsActive(href);
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={navItemClass(active)}
    >
      {children}
    </Link>
  );
}
