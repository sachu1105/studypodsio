import type { Metadata } from "next";
import { AdminMobileBar, AdminSidebar, type AdminUser } from "@/components/admin/admin-nav";
import { getUser, requireAdmin } from "@/lib/auth";

export const metadata: Metadata = {
  title: { default: "Admin", template: "%s · Admin · StudyPods" },
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const [profile, sessionUser] = await Promise.all([requireAdmin(), getUser()]);
  const user: AdminUser = {
    name: profile.fullName?.trim() || sessionUser?.email?.split("@")[0] || "Admin",
    email: sessionUser?.email ?? null,
  };

  return (
    <div className="min-h-dvh bg-subtle lg:grid lg:grid-cols-[16rem_minmax(0,1fr)]">
      <AdminSidebar user={user} />
      <div className="flex min-h-dvh min-w-0 flex-col">
        <AdminMobileBar user={user} />
        <main id="main" className="w-full flex-1 px-4 pt-6 pb-12 sm:px-6 lg:px-10 lg:pt-9">
          {/* Centred, so a wide screen has even space on both sides instead of everything in the left corner. */}
          <div className="mx-auto w-full max-w-7xl">{children}</div>
        </main>
      </div>
    </div>
  );
}
