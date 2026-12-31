import type { Metadata } from "next";
import Link from "next/link";
import { LoginForm } from "@/components/auth/login-form";
import { Logo } from "@/components/layout/logo";
import { MobileNav } from "@/components/layout/mobile-nav";
import { isEmailCodeLoginEnabled, isSupabaseConfigured } from "@/lib/env";
import { features } from "@/lib/site";
import { safeNextPath } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Sign in",
  description: features.studyNotes
    ? "Sign in to StudyPods to read the topic guides, practise and attempt previous year papers."
    : "Sign in to StudyPods to attempt previous year papers and track your scores.",
  robots: { index: false },
};

const ERRORS: Record<string, string> = {
  oauth: "Google sign-in couldn't start. Please try again.",
  callback: "Sign-in didn't complete. Please try again.",
  link: "That sign-in link is invalid or has expired. Please sign in again.",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const { next, error } = await searchParams;
  const nextPath = safeNextPath(next);

  return (
    <>
      <main
        id="main"
        className="flex min-h-dvh flex-col items-center justify-center bg-subtle px-4 pt-10 pb-[calc(var(--mobile-nav-space)+1.5rem)] md:pb-10"
      >
        <div className="w-full max-w-sm">
          <div className="mb-8 flex justify-center">
            <Link href="/" aria-label="StudyPods home">
              <Logo />
            </Link>
          </div>
          <div className="rounded-2xl border bg-card p-6 sm:p-8">
            <div className="mb-6 space-y-1.5">
              <h1 className="text-2xl font-medium tracking-tight">Sign in</h1>
              <p className="text-muted-foreground">
                Free account. Track your progress and attempt previous year papers.
              </p>
            </div>
            {isSupabaseConfigured ? (
              <LoginForm
                next={nextPath}
                initialError={error ? ERRORS[error] : undefined}
                emailCode={isEmailCodeLoginEnabled}
              />
            ) : (
              <p className="rounded-lg bg-warning-soft p-4 text-sm text-warning-soft-foreground">
                Sign-in is not configured yet. Add your Supabase keys to <code>.env.local</code>{" "}
                (see <code>.env.example</code>) and restart the dev server.
              </p>
            )}
          </div>
          <p className="mt-6 text-center text-sm text-muted-foreground">
            By continuing you agree to the{" "}
            <Link href="/terms" className="underline underline-offset-4 hover:text-foreground">
              terms of use
            </Link>{" "}
            and{" "}
            <Link href="/privacy" className="underline underline-offset-4 hover:text-foreground">
              privacy policy
            </Link>
            .
          </p>
        </div>
      </main>
      <MobileNav />
    </>
  );
}
