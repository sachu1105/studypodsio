"use client";

import Link from "next/link";
import { ChevronDown, ClipboardList, LayoutDashboard, LogOut, Mail, User } from "lucide-react";
import { signOut } from "@/app/(auth)/login/actions";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export type UserMenuProps = {
  name: string;
  email: string | null;
  isAdmin: boolean;
  onSignOut?: () => void;
};

function Avatar({ initial, className }: { initial: string; className?: string }) {
  return (
    <span
      className={`grid shrink-0 place-items-center rounded-full bg-primary text-sm font-semibold text-primary-foreground ${className ?? ""}`}
      aria-hidden="true"
    >
      {initial}
    </span>
  );
}

export function UserMenu({ name, email, isAdmin, onSignOut }: UserMenuProps) {
  const initial = name.charAt(0).toUpperCase();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="group flex h-10 items-center gap-1.5 rounded-full border bg-card py-1 pr-2.5 pl-1 transition-colors hover:bg-muted data-[state=open]:bg-muted"
        aria-label="Account menu"
      >
        <Avatar initial={initial} className="size-8" />
        <ChevronDown
          className="size-4 text-muted-foreground transition-transform duration-200 group-data-[state=open]:rotate-180"
          aria-hidden="true"
        />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72">
        <DropdownMenuLabel className="flex items-center gap-3 rounded-xl bg-subtle p-3">
          <Avatar initial={initial} className="size-10 text-base" />
          <span className="min-w-0">
            <span className="block truncate font-semibold">{name}</span>
            {email && <span className="block truncate text-xs text-muted-foreground">{email}</span>}
          </span>
        </DropdownMenuLabel>

        <DropdownMenuGroup className="mt-1.5">
          <DropdownMenuItem asChild>
            <Link href="/account">
              <User /> My account
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link href="/account#attempts">
              <ClipboardList /> My attempts
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link href={isAdmin ? "/admin/feedback" : "/feedback"}>
              <Mail /> {isAdmin ? "Letters from students" : "Write to us"}
            </Link>
          </DropdownMenuItem>
          {isAdmin && (
            <DropdownMenuItem asChild>
              <Link href="/admin">
                <LayoutDashboard /> Admin panel
                <DropdownMenuShortcut className="rounded-md bg-primary-soft px-1.5 py-0.5 font-medium text-primary-soft-foreground">
                  Admin
                </DropdownMenuShortcut>
              </Link>
            </DropdownMenuItem>
          )}
        </DropdownMenuGroup>

        <DropdownMenuSeparator />
        <form action={signOut} onSubmit={onSignOut}>
          <DropdownMenuItem asChild>
            <button
              type="submit"
              className="w-full text-danger-soft-foreground data-[highlighted]:bg-danger-soft [&_svg]:!text-current"
            >
              <LogOut /> Sign out
            </button>
          </DropdownMenuItem>
        </form>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
