"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, ChevronDown } from "lucide-react";
import { GuideIcon } from "@/components/guides/guide-icon";
import { isActivePath, navItemClass } from "@/components/layout/nav-link";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { GUIDE_PATHS, GUIDES, GUIDES_HREF } from "@/lib/guides";
import { cn } from "@/lib/utils";

/** The special topics, behind one item of the header menu. */
export function GuidesMenu({ label }: { label: string }) {
  const pathname = usePathname();
  const active = GUIDE_PATHS.some((p) => isActivePath(pathname, p));
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger className={cn(navItemClass(active), "group gap-1.5 pr-3")}>
        {label}
        {active && <span className="sr-only">, current section</span>}
        <ChevronDown className="size-4 transition-transform duration-200 group-data-[state=open]:rotate-180" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="center" sideOffset={12} className="w-80">
        {GUIDES.map((g) => (
          <DropdownMenuItem key={g.href} asChild className="py-2.5">
            <Link href={g.href} aria-current={[g.href, ...(g.also ?? [])].some((p) => isActivePath(pathname, p)) ? "page" : undefined}>
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary-soft">
                <GuideIcon icon={g.icon} className="!size-5 !text-primary-soft-foreground" />
              </span>
              <span className="min-w-0">
                <span className="block text-[0.9375rem]">{g.title}</span>
                <span className="block text-sm font-normal text-muted-foreground">{g.short}</span>
              </span>
            </Link>
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href={GUIDES_HREF}>
            All guides <ArrowRight className="ml-auto" />
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
