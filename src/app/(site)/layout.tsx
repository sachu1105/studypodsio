import { Suspense } from "react";
import { SignOutNotice } from "@/components/auth/sign-out-notice";
import { InstallBanner } from "@/components/install/install-banner";
import { AnnouncementBanner } from "@/components/layout/announcement-banner";
import { MobileNav } from "@/components/layout/mobile-nav";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col pb-mobile-nav">
      <AnnouncementBanner />
      <SiteHeader />
      <main id="main" className="min-h-[60dvh] flex-1">
        {children}
      </main>
      <SiteFooter />
      {/* Before the banner, which moves down when the tab bar hides. */}
      <MobileNav />
      <InstallBanner />
      <Suspense fallback={null}>
        <SignOutNotice />
      </Suspense>
    </div>
  );
}
