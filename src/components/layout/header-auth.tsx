"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import type { MeResponse } from "@/app/api/me/route";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

// Only signed-in users need the dropdown (Radix + positioning), so keep it out of the initial bundle.
const UserMenu = dynamic(
  () => import("@/components/layout/user-menu").then((m) => m.UserMenu),
  { ssr: false, loading: () => <Skeleton className="h-10 w-[4.25rem] rounded-full" /> },
);

type State = { status: "loading" } | { status: "ready"; user: MeResponse["user"] };

export function HeaderAuth() {
  const pathname = usePathname();
  const [state, setState] = useState<State>({ status: "loading" });

  // Re-check on navigation so the header updates right after sign-in (layouts don't remount).
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/me", { cache: "no-store", signal: controller.signal })
      .then((r) => (r.ok ? (r.json() as Promise<MeResponse>) : { user: null }))
      .then((data) => setState({ status: "ready", user: data.user }))
      .catch((err: unknown) => {
        if ((err as Error)?.name !== "AbortError") setState({ status: "ready", user: null });
      });
    return () => controller.abort();
  }, [pathname]);

  if (state.status === "loading") {
    return <Skeleton className="h-10 w-[4.25rem] rounded-full" />;
  }

  if (state.user) {
    return (
      <UserMenu
        {...state.user}
        onSignOut={() => setState({ status: "ready", user: null })}
      />
    );
  }

  return (
    <Button asChild size="sm">
      <Link href={pathname === "/login" ? "/login" : `/login?next=${encodeURIComponent(pathname)}`}>
        Sign in
      </Link>
    </Button>
  );
}
