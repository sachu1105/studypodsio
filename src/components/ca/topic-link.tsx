"use client";

import Link from "next/link";
import type { ComponentProps } from "react";

/**
 * A topic in the list that stays beside the stories on a wide screen. Picked from far down the page, it goes back to
 * the top, so the new list starts at its first story. On a phone the topics scroll away, and the page stays where it is.
 */
export function TopicLink(props: ComponentProps<typeof Link>) {
  return (
    <Link
      {...props}
      scroll={false}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey) return;
        if (window.matchMedia("(width >= 64rem)").matches) window.scrollTo({ top: 0, behavior: "instant" });
      }}
    />
  );
}
