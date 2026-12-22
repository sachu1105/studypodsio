"use client";

import { useEffect, useRef } from "react";

/** A horizontally scrolling <nav> that brings its aria-current item into view (tab strips on small screens). */
export function ScrollNav({ children, ...props }: React.ComponentProps<"nav">) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const nav = ref.current;
    const current = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!nav || !current) return;
    const left = current.offsetLeft - nav.offsetLeft - (nav.clientWidth - current.offsetWidth) / 2;
    nav.scrollLeft = Math.max(0, left);
  });
  return (
    <nav ref={ref} {...props}>
      {children}
    </nav>
  );
}
