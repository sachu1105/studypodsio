"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import {
  Activity,
  ChevronDown,
  CreditCard,
  ExternalLink,
  FileQuestion,
  Flag,
  Gauge,
  History,
  House,
  Landmark,
  LayoutDashboard,
  Mail,
  Menu,
  Network,
  Newspaper,
  Package,
  PenLine,
  Plus,
  ReceiptIndianRupee,
  Rocket,
  ScrollText,
  Settings,
  Users,
  X,
} from "lucide-react";
import { Logo } from "@/components/layout/logo";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { cn } from "@/lib/utils";

type NavItem = { href: string; label: string; icon: typeof LayoutDashboard; exact?: boolean; also?: string[] };

/** What an admin does most: build the syllabus guides and add previous year papers, mostly from JSON. */
const main: NavItem[] = [
  { href: "/admin", label: "Dashboard", icon: LayoutDashboard, exact: true },
  { href: "/admin/exams", label: "Syllabus", icon: Network, also: ["/admin/topics"] },
  { href: "/admin/pyq", label: "Previous papers", icon: History },
  { href: "/admin/descriptive", label: "Writing guides", icon: PenLine },
  { href: "/admin/current-affairs", label: "Current affairs", icon: Newspaper },
  { href: "/admin/constitution", label: "Constitution", icon: Landmark },
  { href: "/admin/space", label: "Space & Missiles", icon: Rocket },
  { href: "/admin/home", label: "Home page", icon: House },
  { href: "/admin/users", label: "Users", icon: Users },
  { href: "/admin/feedback", label: "Letters", icon: Mail },
  { href: "/admin/activity", label: "Activity log", icon: Activity },
  { href: "/admin/usage", label: "Usage", icon: Gauge },
];

/** Less frequent: folded away under "More". */
const more: NavItem[] = [
  { href: "/admin/questions", label: "Question bank", icon: FileQuestion },
  { href: "/admin/reports", label: "Question reports", icon: Flag },
  { href: "/admin/bundles", label: "Paid bundles", icon: Package },
  { href: "/admin/payments", label: "Payments", icon: CreditCard },
  { href: "/admin/purchases", label: "Purchases", icon: ReceiptIndianRupee },
  { href: "/admin/policies", label: "Policies", icon: ScrollText },
  { href: "/admin/settings", label: "Settings", icon: Settings },
];

const matches = (pathname: string, base: string) => pathname === base || pathname.startsWith(`${base}/`);

function isActive(pathname: string, item: NavItem) {
  if (item.exact) return pathname === item.href;
  return matches(pathname, item.href) || (item.also ?? []).some((b) => matches(pathname, b));
}

export type AdminUser = { name: string; email: string | null };

function Brand() {
  return (
    // Named by its visible text ("StudyPods Admin"), so voice-control users can say what they see.
    <Link href="/admin" className="flex items-center gap-2.5 rounded-md">
      <Logo />{" "}
      <span className="rounded-md bg-primary-soft px-1.5 py-0.5 text-[0.6875rem] font-semibold tracking-wide text-primary-soft-foreground uppercase">
        Admin
      </span>
    </Link>
  );
}

function NavItemLink({ item, active, onNavigate }: { item: NavItem; active: boolean; onNavigate?: () => void }) {
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={cn(
        "group flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors",
        active ? "bg-primary-soft text-primary-soft-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
      )}
    >
      <Icon
        className={cn("size-[1.125rem] shrink-0", active ? "text-primary" : "text-muted-foreground group-hover:text-foreground")}
        aria-hidden="true"
      />
      {item.label}
    </Link>
  );
}

function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const addActive = matches(pathname, "/admin/import");
  const moreActive = more.some((i) => isActive(pathname, i));
  return (
    <nav aria-label="Admin" className="flex-1 overflow-y-auto px-3 py-5">
      <Link
        href="/admin/import"
        onClick={onNavigate}
        aria-current={addActive ? "page" : undefined}
        className={cn(
          "mb-5 flex h-11 items-center justify-center gap-2 rounded-full text-sm font-semibold transition-colors",
          addActive ? "bg-primary-soft text-primary-soft-foreground ring-1 ring-primary" : "bg-primary text-primary-foreground hover:bg-primary-hover",
        )}
      >
        <Plus className="size-[1.125rem]" aria-hidden="true" /> Add content
      </Link>
      <ul className="space-y-0.5">
        {main.map((item) => (
          <li key={item.href}>
            <NavItemLink item={item} active={isActive(pathname, item)} onNavigate={onNavigate} />
          </li>
        ))}
      </ul>
      <details className="group mt-5" open={moreActive || undefined}>
        <summary className="flex cursor-pointer list-none items-center justify-between rounded-lg px-3 py-2 text-[0.6875rem] font-semibold tracking-[0.08em] text-muted-foreground uppercase hover:text-foreground [&::-webkit-details-marker]:hidden">
          More
          <ChevronDown className="size-4 transition-transform group-open:rotate-180" aria-hidden="true" />
        </summary>
        <ul className="mt-1 space-y-0.5">
          {more.map((item) => (
            <li key={item.href}>
              <NavItemLink item={item} active={isActive(pathname, item)} onNavigate={onNavigate} />
            </li>
          ))}
        </ul>
      </details>
    </nav>
  );
}

function UserFooter({ user }: { user: AdminUser }) {
  const initials =
    user.name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase())
      .join("") || "A";
  return (
    <div className="border-t p-3">
      <Link
        href="/"
        className="flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
      >
        <ExternalLink className="size-[1.125rem]" aria-hidden="true" />
        View site
      </Link>
      <div className="mt-2 flex items-center gap-3 rounded-lg bg-subtle px-3 py-2.5">
        <span
          className="grid size-9 shrink-0 place-items-center rounded-full bg-primary text-sm font-semibold text-primary-foreground"
          aria-hidden="true"
        >
          {initials}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">{user.name}</span>
          <span className="block truncate text-xs text-muted-foreground">{user.email ?? "Administrator"}</span>
        </span>
        <ThemeToggle />
      </div>
    </div>
  );
}

/** Desktop: a full-height sidebar pinned to the left edge. */
export function AdminSidebar({ user }: { user: AdminUser }) {
  return (
    <aside className="sticky top-0 hidden h-dvh flex-col border-r bg-card lg:flex">
      <div className="flex h-16 shrink-0 items-center border-b px-6">
        <Brand />
      </div>
      <NavLinks />
      <UserFooter user={user} />
    </aside>
  );
}

/** Phones and tablets: a top bar with a menu button that slides the same sidebar in from the left. */
export function AdminMobileBar({ user }: { user: AdminUser }) {
  const [open, setOpen] = React.useState(false);
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-background/95 px-2 backdrop-blur lg:hidden">
      <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
        <DialogPrimitive.Trigger className="grid size-10 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground">
          <Menu className="size-5" aria-hidden="true" />
          <span className="sr-only">Open menu</span>
        </DialogPrimitive.Trigger>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px] data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
          <DialogPrimitive.Content className="fixed inset-y-0 left-0 z-50 flex w-[min(18rem,85vw)] flex-col border-r bg-card shadow-xl data-[state=closed]:animate-out data-[state=closed]:slide-out-to-left data-[state=open]:animate-in data-[state=open]:slide-in-from-left">
            <DialogPrimitive.Title className="sr-only">Admin menu</DialogPrimitive.Title>
            <div className="flex h-14 shrink-0 items-center justify-between border-b pr-2 pl-5">
              <Brand />
              <DialogPrimitive.Close className="grid size-10 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground">
                <X className="size-5" aria-hidden="true" />
                <span className="sr-only">Close menu</span>
              </DialogPrimitive.Close>
            </div>
            <NavLinks onNavigate={() => setOpen(false)} />
            <UserFooter user={user} />
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
      <Brand />
      <div className="ml-auto">
        <ThemeToggle />
      </div>
    </header>
  );
}
