"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useEffect, useState } from "react";
import { todayIST } from "@/lib/ca/constants";

const DAY_MS = 86_400_000;

/**
 * "3 days left to apply · Closes 4 January", in days of Indian time; nothing once the day has passed. Pages are cached,
 * so the browser counts again with today's date.
 */
export function ApplyCountdown({ iso, day, serverToday }: { iso: string; day: string; serverToday: string }) {
  const [today, setToday] = useState(serverToday);
  useEffect(() => setToday(todayIST()), []);
  const left = Math.round((Date.parse(iso) - Date.parse(today)) / DAY_MS);
  if (left < 0) return null;
  return (
    <div role="region" aria-label="Announcement" className="border-b bg-primary-soft text-sm font-medium text-primary-soft-foreground">
      <Link href="/kerala-high-court-assistant" className="group flex min-h-10 items-center justify-center gap-2 px-3 whitespace-nowrap underline-offset-4 hover:underline max-[22.49rem]:text-[0.8125rem]">
        <span>
          <span className="font-semibold">{left === 0 ? "Last day to apply" : left === 1 ? "1 day left to apply" : `${left} days left to apply`}</span>
          <span aria-hidden="true"> · </span>
          <span className="sr-only">. </span>
          {left === 0 ? "Closes today" : `Closes ${day}`}
        </span>
        <ArrowRight className="size-4 shrink-0 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
      </Link>
    </div>
  );
}
