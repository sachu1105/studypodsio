"use client";

import { usePathname } from "next/navigation";

/**
 * Renders children everywhere except the listed paths (exact match) or under the listed prefixes, e.g. a footer CTA
 * that would repeat the home hero or compete with a test's own Start button.
 */
export function HideOnPaths({
  paths = [],
  prefixes = [],
  children,
}: {
  paths?: string[];
  prefixes?: string[];
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const hidden = paths.includes(pathname) || prefixes.some((p) => pathname.startsWith(p));
  return hidden ? null : <>{children}</>;
}
