"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useEffect, useState } from "react";
import { bannerWords, type Banner } from "@/lib/banner";
import { todayIST } from "@/lib/ca/constants";
import { cn } from "@/lib/utils";

/**
 * "3 days left to apply · Closes 4 January", or the admin's own message; nothing once its last day has passed. Pages
 * are cached, so the browser works it out again with today's date in India.
 */
export function AnnouncementBar({ banner, serverToday, label = "Announcement" }: { banner: Banner; serverToday: string; label?: string }) {
  const [today, setToday] = useState(serverToday);
  useEffect(() => setToday(todayIST()), []);
  const words = bannerWords(banner, today);
  if (!words) return null;

  const row = cn(
    "flex min-h-10 items-center justify-center gap-2 px-3",
    // The countdown always fits on one line; a message may need two on a phone.
    words.strong ? "whitespace-nowrap max-[22.49rem]:text-[0.8125rem]" : "container-page py-2 text-center text-balance",
  );
  const content = (
    <span className="min-w-0 break-words">
      {words.strong && (
        <>
          <span className="font-semibold">{words.strong}</span>
          <span aria-hidden="true"> · </span>
          <span className="sr-only">. </span>
        </>
      )}
      {words.text}
    </span>
  );
  const linked = cn("group underline-offset-4 hover:underline", row);
  const arrow = <ArrowRight className="size-4 shrink-0 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />;

  return (
    <div role="region" aria-label={label} className="border-b bg-primary-soft text-sm font-medium text-primary-soft-foreground">
      {!banner.href ? (
        <p className={row}>{content}</p>
      ) : banner.href.startsWith("/") ? (
        <Link href={banner.href} className={linked}>
          {content}
          {arrow}
        </Link>
      ) : (
        <a href={banner.href} target="_blank" rel="noopener noreferrer" className={linked}>
          {content}
          {arrow}
          <span className="sr-only">(opens in a new tab)</span>
        </a>
      )}
    </div>
  );
}
