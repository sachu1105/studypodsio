import Link from "next/link";
import { Logo } from "@/components/layout/logo";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main id="main" className="flex min-h-dvh flex-col items-center justify-center px-4 text-center">
      <Link href="/" aria-label="StudyPods home" className="mb-10">
        <Logo />
      </Link>
      <p className="text-sm font-medium text-primary">404</p>
      <h1 className="mt-2 text-2xl font-medium tracking-tight">This page isn&apos;t here</h1>
      <p className="mt-2 max-w-sm text-muted-foreground">
        It may have moved, or the link may be wrong. Let&apos;s get you back to studying.
      </p>
      <Button asChild className="mt-8">
        <Link href="/">Go to home</Link>
      </Button>
    </main>
  );
}
