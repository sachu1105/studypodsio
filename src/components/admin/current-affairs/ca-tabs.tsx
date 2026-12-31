"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const tabs = [
  { href: "/admin/current-affairs/inbox", label: "Inbox" },
  { href: "/admin/current-affairs", label: "Stories" },
  { href: "/admin/current-affairs/new", label: "Add manually" },
  { href: "/admin/current-affairs/import", label: "Import JSON" },
  { href: "/admin/current-affairs/digests", label: "Weekly digests" },
  { href: "/admin/current-affairs/year", label: "Year-end edition" },
  { href: "/admin/current-affairs/sources", label: "Sources" },
];

export function CaAdminTabs({ inboxCount }: { inboxCount?: number }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Current affairs" className="relative -mx-4 mb-6 overflow-x-auto px-4 sm:mx-0 sm:px-0">
      <ul className="flex min-w-max gap-1 border-b">
        {tabs.map((t) => {
          const active = pathname === t.href;
          return (
            <li key={t.href}>
              <Link
                href={t.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "-mb-px inline-flex h-10 items-center border-b-2 px-3 text-sm font-medium transition-colors",
                  active
                    ? "border-primary text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground",
                )}
              >
                {t.label}
                {t.href.endsWith("/inbox") && inboxCount ? (
                  <span className="ml-1.5 rounded-full bg-primary-soft px-1.5 text-xs text-primary-soft-foreground tabular-nums">
                    {inboxCount}
                  </span>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
