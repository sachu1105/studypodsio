import Link from "next/link";
import { GuidesMenu } from "@/components/layout/guides-menu";
import { HeaderAuth } from "@/components/layout/header-auth";
import { Logo } from "@/components/layout/logo";
import { NavLink } from "@/components/layout/nav-link";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { mainNav } from "@/lib/site";

/**
 * Static: no cookies are read here, so public pages stay cacheable. The user chip loads client-side.
 * Three columns (brand · nav · actions) so the nav sits on the page's centre line whatever the side widths.
 */
export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-border/70 bg-background/80 backdrop-blur-md supports-[backdrop-filter]:bg-background/65">
      <div className="container-page flex h-16 items-center justify-between gap-4 md:grid md:grid-cols-[1fr_auto_1fr]">
        <Link href="/" aria-label="StudyPods home" className="flex h-10 items-center justify-self-start rounded-lg">
          <Logo />
        </Link>

        <nav aria-label="Main" className="hidden md:block">
          <ul className="flex items-center gap-1 rounded-full border bg-subtle/80 p-1">
            {mainNav.map((item) => (
              <li key={item.href}>
                {item.menu === "guides" ? <GuidesMenu label={item.label} /> : <NavLink href={item.href}>{item.label}</NavLink>}
              </li>
            ))}
          </ul>
        </nav>

        <div className="flex items-center gap-2 justify-self-end">
          <ThemeToggle />
          <HeaderAuth />
        </div>
      </div>
    </header>
  );
}
