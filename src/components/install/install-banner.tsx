"use client";

import Image from "next/image";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { InstallButton } from "@/components/install/install-button";
import { useInstall } from "@/components/install/use-install";
import { siteConfig } from "@/lib/site";

/** Also pre-set in playwright.config.ts, so the banner stays out of the other e2e tests. */
const DISMISSED_KEY = "studypods.install.dismissed";

function remember() {
  try {
    localStorage.setItem(DISMISSED_KEY, "1");
  } catch {
    // Storage blocked: the banner just comes back on the next visit.
  }
}

/** Phones only: offers the app above the tab bar until it's closed or installed. The account page keeps the option. */
export function InstallBanner() {
  const pathname = usePathname();
  const { ready, installed, platform, promptInstall } = useInstall();
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    try {
      setDismissed(localStorage.getItem(DISMISSED_KEY) === "1");
    } catch {
      setDismissed(false);
    }
  }, []);

  useEffect(() => {
    if (installed) remember();
  }, [installed]);

  // The account page has its own install card; on the home and topic pages it would cover the question.
  const hiddenHere = pathname === "/" || pathname === "/account" || /^\/exams\/[^/]+\/[^/]+/.test(pathname);
  if (!ready || installed || dismissed || platform === "desktop" || hiddenHere) return null;

  return (
    <section
      aria-label="Install the app"
      className="fixed inset-x-3 bottom-[calc(var(--mobile-nav-space)+0.75rem)] z-30 mx-auto flex max-w-md animate-in items-center gap-3 rounded-2xl border bg-popover p-3 text-popover-foreground shadow-lg fade-in-0 slide-in-from-bottom-4 transition-[translate] duration-300 ease-out peer-data-hidden/tabs:translate-y-19 motion-reduce:animate-none md:hidden print:hidden"
    >
      <Image src="/icons/icon-192.png" alt="" width={40} height={40} unoptimized className="size-10 shrink-0 rounded-xl" />
      <div className="min-w-0 flex-1">
        <p className="leading-snug font-medium">Install {siteConfig.name}</p>
        <p className="text-sm leading-snug text-muted-foreground">Open it from your home screen.</p>
      </div>
      <InstallButton size="sm" platform={platform} promptInstall={promptInstall} />
      <button
        type="button"
        onClick={() => {
          remember();
          setDismissed(true);
        }}
        className="-mr-1 flex size-10 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
      >
        <X className="size-5" aria-hidden="true" />
        <span className="sr-only">Close install message</span>
      </button>
    </section>
  );
}
